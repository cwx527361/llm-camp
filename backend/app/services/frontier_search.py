"""External search connectors for Frontier Radar (arXiv + Hacker News)."""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from typing import Any

import httpx

ARXIV_API = "https://export.arxiv.org/api/query"
HN_API = "https://hn.algolia.com/api/v1/search_by_date"
ATOM_NS = {"atom": "http://www.w3.org/2005/Atom"}

_CATEGORY_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    (
        "inference",
        (
            "kv", "cache", "inference", "vllm", "serving", "speculative", "quant",
            "paged", "解码", "推理",
        ),
    ),
    (
        "agent",
        (
            "agent", "rag", "mcp", "a2a", "tool", "prompt", "harness", "loop",
            "智能体", "检索", "工具",
        ),
    ),
    (
        "training",
        (
            "train", "sft", "lora", "dpo", "grpo", "rlhf", "rlvr", "alignment",
            "pretrain", "微调", "对齐", "训练",
        ),
    ),
    ("safety", ("safety", "jailbreak", "red team", "risk", "安全", "对齐")),
    ("eval", ("eval", "benchmark", "leaderboard", "评测", "基准")),
    ("data", ("dataset", "data", "corpus", "数据")),
    (
        "architecture",
        ("attention", "transformer", "moe", "mla", "gqa", "rope", "norm", "architecture", "架构"),
    ),
]


class FrontierFetchError(RuntimeError):
    pass


def _clean(text: str | None) -> str:
    return " ".join((text or "").split())


def infer_category(keyword: str, title: str = "", summary: str = "") -> str:
    haystack = f"{keyword} {title} {summary}".casefold()
    for category, keywords in _CATEGORY_KEYWORDS:
        if any(word in haystack for word in keywords):
            return category
    return "discovered"


def _arxiv_entry(entry: ET.Element) -> dict[str, Any] | None:
    raw_id = _clean(entry.findtext("atom:id", default="", namespaces=ATOM_NS))
    title = _clean(entry.findtext("atom:title", default="", namespaces=ATOM_NS))
    if not raw_id or not title:
        return None
    external_id = raw_id.rsplit("/", 1)[-1]
    link = _clean(entry.findtext("atom:id", default=raw_id, namespaces=ATOM_NS))
    for link_el in entry.findall("atom:link", ATOM_NS):
        if link_el.attrib.get("rel") == "alternate" and link_el.attrib.get("href"):
            link = link_el.attrib["href"]
            break
    authors = [
        _clean(author.findtext("atom:name", default="", namespaces=ATOM_NS))
        for author in entry.findall("atom:author", ATOM_NS)
    ]
    summary = _clean(entry.findtext("atom:summary", default="", namespaces=ATOM_NS))
    published = _clean(entry.findtext("atom:published", default="", namespaces=ATOM_NS))[:10]
    categories = [
        tag.attrib.get("term", "")
        for tag in entry.findall("atom:category", ATOM_NS)
        if tag.attrib.get("term")
    ]
    return {
        "source": "arxiv",
        "external_id": external_id,
        "title": title,
        "url": link,
        "summary": summary[:1800],
        "authors": [name for name in authors if name],
        "published_date": published,
        "source_type": "paper",
        "raw": {"arxiv_categories": categories, "id": raw_id},
    }


async def fetch_arxiv(
    keyword: str, max_results: int, timeout: float = 15.0
) -> list[dict[str, Any]]:
    params: dict[str, str | int] = {
        "search_query": f'all:"{keyword}"',
        "start": 0,
        "max_results": max_results,
        "sortBy": "submittedDate",
        "sortOrder": "descending",
    }
    headers = {"User-Agent": "LLM-Camp/0.1 (personal learning platform)"}
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            response = await client.get(ARXIV_API, params=params, headers=headers)
            response.raise_for_status()
        root = ET.fromstring(response.text)
    except (httpx.HTTPError, ET.ParseError) as exc:
        raise FrontierFetchError(f"arXiv 检索失败：{exc}") from exc
    items: list[dict[str, Any]] = []
    for entry in root.findall("atom:entry", ATOM_NS):
        record = _arxiv_entry(entry)
        if record is not None:
            items.append(record)
    return items[:max_results]


async def fetch_hackernews(
    keyword: str, max_results: int, timeout: float = 15.0
) -> list[dict[str, Any]]:
    params: dict[str, str | int] = {
        "query": keyword,
        "tags": "story",
        "hitsPerPage": max(1, min(50, max_results)),
    }
    headers = {"User-Agent": "LLM-Camp/0.1 (personal learning platform)"}
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            response = await client.get(HN_API, params=params, headers=headers)
            response.raise_for_status()
            data = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise FrontierFetchError(f"Hacker News 检索失败：{exc}") from exc
    hits = data.get("hits") if isinstance(data, dict) else None
    if not isinstance(hits, list):
        return []
    items: list[dict[str, Any]] = []
    for hit in hits:
        if not isinstance(hit, dict) or not hit.get("title"):
            continue
        object_id = str(hit.get("objectID") or "")
        if not object_id:
            continue
        url = str(hit.get("url") or f"https://news.ycombinator.com/item?id={object_id}")
        points = int(hit.get("points") or 0)
        comments = int(hit.get("num_comments") or 0)
        created = str(hit.get("created_at") or "")[:10]
        raw_text = _clean(str(hit.get("story_text") or ""))
        summary = (
            f"Hacker News 热门讨论：{points} points · {comments} comments"
            + (f"。{raw_text[:900]}" if raw_text else "。点击原文查看完整讨论与链接。")
        )
        items.append(
            {
                "source": "hackernews",
                "external_id": object_id,
                "title": _clean(str(hit.get("title")))[:380],
                "url": url[:580],
                "summary": summary[:1800],
                "authors": [str(hit.get("author") or "")] if hit.get("author") else [],
                "published_date": created,
                "source_type": "blog",
                "raw": {"points": points, "comments": comments, "hn_url": f"https://news.ycombinator.com/item?id={object_id}"},
            }
        )
    return items[:max_results]


def normalize_item(item: dict[str, Any], keyword: str) -> dict[str, Any]:
    source = str(item.get("source") or "arxiv")
    external_id = str(item.get("external_id") or "").strip()
    if not external_id:
        external_id = re.sub(r"[^a-zA-Z0-9._-]+", "-", str(item.get("url") or keyword))[:80]
    item_id = f"{source}:{external_id}"[:96]
    title = _clean(str(item.get("title") or ""))[:380]
    summary = _clean(str(item.get("summary") or ""))[:1800]
    published = str(item.get("published_date") or "")[:10]
    tags = [keyword.strip().lower(), source]
    if source == "arxiv":
        tags.append("paper")
    return {
        "id": item_id,
        "source": source,
        "external_id": external_id,
        "title": title or "(untitled)",
        "url": str(item.get("url") or "")[:580],
        "summary": summary,
        "authors": [str(a) for a in item.get("authors") or []][:12],
        "published_date": published,
        "category": infer_category(keyword, title, summary),
        "source_type": str(item.get("source_type") or ("paper" if source == "arxiv" else "blog")),
        "tags": list(dict.fromkeys(tags)),
        "raw": item.get("raw") if isinstance(item.get("raw"), dict) else {},
    }


async def search_external(
    keyword: str,
    sources: list[str],
    max_results: int = 6,
    timeout: float = 15.0,
) -> tuple[list[dict[str, Any]], list[str]]:
    items: list[dict[str, Any]] = []
    errors: list[str] = []
    for source in sources:
        try:
            if source == "arxiv":
                fetched = await fetch_arxiv(keyword, max_results, timeout)
            elif source == "hackernews":
                fetched = await fetch_hackernews(keyword, max_results, timeout)
            else:
                errors.append(f"不支持的来源：{source}")
                continue
            for record in fetched:
                normalized = normalize_item(record, keyword)
                if normalized["title"] and normalized["url"]:
                    items.append(normalized)
        except FrontierFetchError as exc:
            errors.append(str(exc))
        except Exception as exc:  # keep one failing source from breaking refresh
            errors.append(f"{source} 检索异常：{exc}")
    deduped: dict[str, dict[str, Any]] = {}
    for item in items:
        deduped.setdefault(item["id"], item)
    return list(deduped.values()), errors
