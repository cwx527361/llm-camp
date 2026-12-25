"""OpenAI-compatible client for local LM Studio / any compatible endpoint."""

from __future__ import annotations

import asyncio
import ipaddress
import json
import re
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Any, Literal
from urllib.parse import urlparse

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import Setting

CONNECT_TIMEOUT = 3.0
STATUS_TIMEOUT = 3.0


class LlmError(RuntimeError):
    pass


class LlmHttpError(LlmError):
    def __init__(self, message: str, status_code: int) -> None:
        super().__init__(message)
        self.status_code = status_code


@dataclass(frozen=True)
class LlmConfig:
    base_url: str
    model: str


@dataclass(frozen=True)
class LlmStreamChunk:
    """One normalized piece of an OpenAI-compatible streaming response."""

    kind: Literal["content", "reasoning", "tool_call"]
    text: str = ""
    tool_index: int = 0
    tool_id: str = ""
    tool_name: str = ""
    tool_arguments_delta: str = ""


def resolve_config(db: Session, app_settings: Settings) -> LlmConfig:
    base_url = app_settings.llm_base_url
    model = app_settings.llm_model
    rows = db.scalars(
        select(Setting).where(Setting.key.in_(("llm_base_url", "llm_model")))
    ).all()
    for row in rows:
        if row.key == "llm_base_url":
            base_url = row.value
        elif row.key == "llm_model":
            model = row.value
    return LlmConfig(base_url=base_url.rstrip("/"), model=model or "auto")


def is_local_url(base_url: str) -> bool:
    try:
        host = (urlparse(base_url).hostname or "").lower()
    except ValueError:
        return False
    if host in {"localhost", "0.0.0.0"}:
        return True
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        return False
    return address.is_loopback or address.is_private


def _friendly_network_error(exc: Exception) -> str:
    if isinstance(exc, httpx.HTTPStatusError):
        return f"模型端点返回 HTTP {exc.response.status_code}，请检查 LM Studio 是否已加载模型"
    if isinstance(exc, (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout)):
        return "无法连接 LM Studio（本地模型服务未启动或端点不可达）"
    if isinstance(exc, httpx.TimeoutException):
        return "模型服务响应超时"
    return f"模型服务请求失败：{exc}"


def _client(timeout: httpx.Timeout | float, base_url: str) -> httpx.AsyncClient:
    # macOS/system proxies are discovered from system settings even when no
    # proxy env vars are set. Never send localhost/LAN model traffic through
    # those proxies (LM Studio would otherwise receive the proxy's 502).
    # Remote user-configured endpoints keep the system proxy behaviour.
    return httpx.AsyncClient(timeout=timeout, trust_env=not is_local_url(base_url))


async def fetch_models(base_url: str, timeout: float = STATUS_TIMEOUT) -> list[str]:
    url = f"{base_url.rstrip('/')}/models"
    try:
        async with _client(httpx.Timeout(timeout), base_url) as client:
            response = await client.get(url)
            response.raise_for_status()
            data = response.json()
    except Exception as exc:
        raise LlmError(_friendly_network_error(exc)) from exc
    items = data.get("data") if isinstance(data, dict) else None
    if not isinstance(items, list):
        return []
    return [
        str(item["id"])
        for item in items
        if isinstance(item, dict) and isinstance(item.get("id"), str)
    ]


async def check_status(base_url: str, model: str) -> dict[str, Any]:
    local = is_local_url(base_url)
    try:
        models = await asyncio.wait_for(fetch_models(base_url), timeout=STATUS_TIMEOUT)
    except Exception as exc:
        message = str(exc) if isinstance(exc, LlmError) else _friendly_network_error(exc)
        return {
            "connected": False,
            "models": [],
            "base_url": base_url,
            "model": model,
            "selected_model": None,
            "is_local": local,
            "error": message,
        }
    selected = model if model != "auto" and model else (models[0] if models else None)
    if model == "auto" and models:
        selected = models[0]
    return {
        "connected": True,
        "models": models,
        "base_url": base_url,
        "model": model,
        "selected_model": selected,
        "is_local": local,
        "error": None,
    }


async def resolve_model(base_url: str, requested: str, timeout: float = STATUS_TIMEOUT) -> str:
    if requested and requested != "auto":
        return requested
    try:
        models = await asyncio.wait_for(fetch_models(base_url), timeout=timeout)
    except Exception as exc:
        message = str(exc) if isinstance(exc, LlmError) else _friendly_network_error(exc)
        raise LlmError(message) from exc
    if not models:
        raise LlmError("LM Studio 当前没有可用模型，请先在 LM Studio 中加载一个模型")
    return models[0]


def _timeout(read: float) -> httpx.Timeout:
    return httpx.Timeout(connect=CONNECT_TIMEOUT, read=read, write=30.0, pool=CONNECT_TIMEOUT)


def _text_value(value: Any) -> str:
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        parts: list[str] = []
        for item in value:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict):
                for key in ("text", "content"):
                    inner = item.get(key)
                    if isinstance(inner, str):
                        parts.append(inner)
                        break
        return "".join(parts)
    return ""


class _ThinkTagSplitter:
    """Split inline think-tag markup from model content.

    Some local models expose their chain of thought through a dedicated
    reasoning field, while others still embed think tags or <reasoning> tags in
    `content`. Supporting both keeps the reasoning UI useful across LM Studio
    models and versions.
    """

    _OPEN_TAGS = ("<" + "think" + ">", "<reasoning>")
    _CLOSE_TAGS = ("</" + "think" + ">", "</reasoning>")

    def __init__(self) -> None:
        self.mode = "content"
        self.buffer = ""

    def _find_earliest(self, tags: tuple[str, ...]) -> tuple[int, str] | None:
        best: tuple[int, str] | None = None
        for tag in tags:
            position = self.buffer.find(tag)
            if position != -1 and (best is None or position < best[0]):
                best = (position, tag)
        return best

    def _partial_suffix(self, tags: tuple[str, ...]) -> int:
        longest = 0
        for tag in tags:
            for size in range(min(len(tag) - 1, len(self.buffer)), 0, -1):
                if self.buffer.endswith(tag[:size]):
                    longest = max(longest, size)
                    break
        return longest

    def feed(self, text: str) -> list[tuple[str, str]]:
        self.buffer += text
        pieces: list[tuple[str, str]] = []
        while self.buffer:
            if self.mode == "content":
                hit = self._find_earliest(self._OPEN_TAGS)
                if hit is None:
                    hold = self._partial_suffix(self._OPEN_TAGS)
                    if hold:
                        if len(self.buffer) > hold:
                            pieces.append(("content", self.buffer[:-hold]))
                        self.buffer = self.buffer[-hold:]
                    else:
                        pieces.append(("content", self.buffer))
                        self.buffer = ""
                    break
                position, tag = hit
                if position > 0:
                    pieces.append(("content", self.buffer[:position]))
                self.buffer = self.buffer[position + len(tag) :]
                self.mode = "reasoning"
            else:
                hit = self._find_earliest(self._CLOSE_TAGS)
                if hit is None:
                    hold = self._partial_suffix(self._CLOSE_TAGS)
                    if hold:
                        if len(self.buffer) > hold:
                            pieces.append(("reasoning", self.buffer[:-hold]))
                        self.buffer = self.buffer[-hold:]
                    else:
                        pieces.append(("reasoning", self.buffer))
                        self.buffer = ""
                    break
                position, tag = hit
                if position > 0:
                    pieces.append(("reasoning", self.buffer[:position]))
                self.buffer = self.buffer[position + len(tag) :]
                self.mode = "content"
        return [(kind, text) for kind, text in pieces if text]

    def flush(self) -> list[tuple[str, str]]:
        text = self.buffer
        self.buffer = ""
        return [(self.mode, text)] if text else []


def _tool_call_chunks(source: dict[str, Any]) -> list[LlmStreamChunk]:
    chunks: list[LlmStreamChunk] = []
    raw_tool_calls = source.get("tool_calls")
    if isinstance(raw_tool_calls, list):
        for position, raw_call in enumerate(raw_tool_calls):
            if not isinstance(raw_call, dict):
                continue
            raw_index = raw_call.get("index")
            index = raw_index if isinstance(raw_index, int) and raw_index >= 0 else position
            function = raw_call.get("function")
            function = function if isinstance(function, dict) else {}
            call_id = ""
            raw_id = raw_call.get("id")
            if isinstance(raw_id, str):
                call_id = raw_id
            name = ""
            raw_name = function.get("name")
            if isinstance(raw_name, str):
                name = raw_name
            raw_args = function.get("arguments")
            if isinstance(raw_args, dict):
                args_delta = json.dumps(raw_args, ensure_ascii=False)
            elif isinstance(raw_args, str):
                args_delta = raw_args
            else:
                args_delta = ""
            if call_id or name or args_delta:
                chunks.append(
                    LlmStreamChunk(
                        kind="tool_call",
                        tool_index=index,
                        tool_id=call_id,
                        tool_name=name,
                        tool_arguments_delta=args_delta,
                    )
                )
    # Legacy OpenAI function_call deltas (one call, no index/id).
    legacy = source.get("function_call")
    if isinstance(legacy, dict):
        name = ""
        raw_name = legacy.get("name")
        if isinstance(raw_name, str):
            name = raw_name
        raw_args = legacy.get("arguments")
        if isinstance(raw_args, dict):
            args_delta = json.dumps(raw_args, ensure_ascii=False)
        elif isinstance(raw_args, str):
            args_delta = raw_args
        else:
            args_delta = ""
        if name or args_delta:
            chunks.append(
                LlmStreamChunk(
                    kind="tool_call",
                    tool_index=0,
                    tool_name=name,
                    tool_arguments_delta=args_delta,
                )
            )
    return chunks


async def stream_chat(
    base_url: str,
    model: str,
    messages: list[dict[str, str]],
    temperature: float = 0.3,
) -> AsyncIterator[str | LlmStreamChunk]:
    """Stream normalized reasoning, tool-call and content chunks.

    Supports OpenAI-compatible `delta.reasoning_content` / `delta.reasoning`,
    `delta.tool_calls` snapshots, and inline  thinking tags embedded in content.
    Plain-string chunks remain accepted by callers for backwards compatibility
    with older test doubles.
    """
    actual_model = await resolve_model(base_url, model)
    url = f"{base_url.rstrip('/')}/chat/completions"
    payload = {
        "model": actual_model,
        "messages": messages,
        "stream": True,
        "temperature": temperature,
    }
    try:
        async with _client(_timeout(120.0), base_url) as client:
            async with client.stream("POST", url, json=payload) as response:
                if response.status_code >= 400:
                    body = (await response.aread()).decode("utf-8", "replace")[:500]
                    raise LlmHttpError(
                        f"模型服务返回 HTTP {response.status_code}：{body}",
                        response.status_code,
                    )
                splitter = _ThinkTagSplitter()
                async for raw_line in response.aiter_lines():
                    line = raw_line.strip()
                    if not line or line.startswith(":"):
                        continue
                    if not line.startswith("data:"):
                        continue
                    data_text = line[5:].strip()
                    if data_text == "[DONE]":
                        break
                    try:
                        data = json.loads(data_text)
                    except json.JSONDecodeError:
                        continue
                    choices = data.get("choices") if isinstance(data, dict) else None
                    if not isinstance(choices, list) or not choices:
                        continue
                    choice = choices[0] if isinstance(choices[0], dict) else {}
                    delta = choice.get("delta")
                    source: dict[str, Any] = {}
                    if isinstance(delta, dict):
                        source = delta
                    else:
                        message = choice.get("message")
                        if isinstance(message, dict):
                            source = message

                    reasoning_text = ""
                    for key in ("reasoning_content", "reasoning"):
                        reasoning_text += _text_value(source.get(key))
                    if reasoning_text:
                        yield LlmStreamChunk(kind="reasoning", text=reasoning_text)

                    for tool_chunk in _tool_call_chunks(source):
                        yield tool_chunk

                    content = _text_value(source.get("content"))
                    if content:
                        for kind, piece in splitter.feed(content):
                            if kind == "reasoning":
                                yield LlmStreamChunk(kind="reasoning", text=piece)
                            else:
                                yield LlmStreamChunk(kind="content", text=piece)

                for kind, piece in splitter.flush():
                    if kind == "reasoning":
                        yield LlmStreamChunk(kind="reasoning", text=piece)
                    else:
                        yield LlmStreamChunk(kind="content", text=piece)
    except LlmHttpError:
        raise
    except Exception as exc:
        raise LlmError(_friendly_network_error(exc)) from exc


def extract_json(text: str) -> Any:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```[a-zA-Z0-9_-]*\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass
    for start, end in (("{", "}"), ("[", "]")):
        first = cleaned.find(start)
        last = cleaned.rfind(end)
        if first != -1 and last > first:
            try:
                return json.loads(cleaned[first : last + 1])
            except json.JSONDecodeError:
                continue
    raise LlmError("模型返回的内容不是合法 JSON")


async def chat_json(
    base_url: str,
    model: str,
    messages: list[dict[str, str]],
    schema: dict[str, Any] | None = None,
    timeout: float = 90.0,
) -> Any:
    actual_model = await resolve_model(base_url, model)
    url = f"{base_url.rstrip('/')}/chat/completions"
    payload: dict[str, Any] = {
        "model": actual_model,
        "messages": messages,
        "temperature": 0.2,
        "stream": False,
    }
    if schema is not None:
        payload["response_format"] = {
            "type": "json_schema",
            "json_schema": {"name": "llm_camp_structured", "schema": schema},
        }
    try:
        async with _client(_timeout(timeout), base_url) as client:
            response = await client.post(url, json=payload)
            if response.status_code in {400, 422} and schema is not None:
                # Some LM Studio builds/models reject json_schema; retry with json_object.
                payload["response_format"] = {"type": "json_object"}
                response = await client.post(url, json=payload)
            if response.status_code >= 400:
                body = response.text[:500]
                raise LlmHttpError(
                    f"模型服务返回 HTTP {response.status_code}：{body}",
                    response.status_code,
                )
            data = response.json()
    except LlmHttpError:
        raise
    except Exception as exc:
        raise LlmError(_friendly_network_error(exc)) from exc

    try:
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise LlmError("模型响应缺少 choices[0].message.content") from exc
    if not isinstance(content, str):
        raise LlmError("模型返回内容为空或格式不支持")
    return extract_json(content)


async def embed_texts(
    base_url: str, model: str, inputs: list[str], timeout: float = 30.0
) -> list[list[float]]:
    """Optional OpenAI-compatible embeddings call (used when an embedding model is configured)."""
    url = f"{base_url.rstrip('/')}/embeddings"
    payload = {"model": model, "input": inputs}
    try:
        async with _client(_timeout(timeout), base_url) as client:
            response = await client.post(url, json=payload)
            response.raise_for_status()
            data = response.json()
    except Exception as exc:
        raise LlmError(_friendly_network_error(exc)) from exc
    items = data.get("data") if isinstance(data, dict) else None
    if not isinstance(items, list):
        raise LlmError("embeddings 响应格式不正确")
    vectors: list[list[float]] = []
    for item in items:
        embedding = item.get("embedding") if isinstance(item, dict) else None
        if not isinstance(embedding, list):
            raise LlmError("embeddings 响应缺少向量")
        vectors.append([float(value) for value in embedding])
    return vectors
