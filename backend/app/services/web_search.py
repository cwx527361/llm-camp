"""DuckDuckGo HTML search with graceful degradation (no API key needed)."""

from __future__ import annotations

import html
import re
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

import httpx

DDG_HTML_URL = "https://html.duckduckgo.com/html/"
BING_HTML_URL = "https://www.bing.com/search"
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/122.0 Safari/537.36"
)
TAG_RE = re.compile(r"<[^>]+>")


class WebSearchError(RuntimeError):
    pass


def _normalize_text(value: str) -> str:
    text = html.unescape(TAG_RE.sub(" ", value))
    return " ".join(text.split())


def _clean_url(href: str) -> str:
    if not href:
        return ""
    if href.startswith("//"):
        href = f"https:{href}"
    parsed = urlparse(href)
    if "duckduckgo.com" in parsed.netloc and parsed.path.startswith("/l/"):
        target = parse_qs(parsed.query).get("uddg")
        if target:
            return unquote(target[0])
    return href


class _DuckDuckGoParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.results: list[dict[str, str]] = []
        self._current: dict[str, str] | None = None
        self._mode: str | None = None
        self._buffer: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = {key: (value or "") for key, value in attrs}
        classes = attributes.get("class", "")
        if tag == "a" and "result__a" in classes:
            self._current = {
                "title": "",
                "url": _clean_url(attributes.get("href", "")),
                "snippet": "",
            }
            self._mode = "title"
            self._buffer = []
        elif (
            self._current is not None
            and "result__snippet" in classes
            and self._mode is None
        ):
            self._mode = "snippet"
            self._buffer = []

    def handle_data(self, data: str) -> None:
        if self._mode is not None:
            self._buffer.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag not in {"a", "div", "span"} or self._mode is None:
            return
        if self._mode == "title":
            if self._current is not None:
                self._current["title"] = _normalize_text("".join(self._buffer))
                self.results.append(self._current)
            self._mode = None
            self._buffer = []
        elif self._mode == "snippet":
            if self._current is not None:
                self._current["snippet"] = _normalize_text("".join(self._buffer))
            self._mode = None
            self._buffer = []


def parse_ddg_html(html_text: str) -> list[dict[str, str]]:
    parser = _DuckDuckGoParser()
    try:
        parser.feed(html_text)
    except Exception:  # malformed HTML should not crash the API
        pass
    return [
        item
        for item in parser.results
        if item.get("title") and item.get("url", "").startswith("http")
    ]


async def ddg_search(
    query: str, max_results: int = 5, timeout: float = 12.0
) -> list[dict[str, str]]:
    query = query.strip()
    if not query:
        return []
    headers = {
        "User-Agent": USER_AGENT,
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    }
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            response = await client.post(
                DDG_HTML_URL,
                data={"q": query, "kl": "cn-zh"},
                headers=headers,
            )
            response.raise_for_status()
            html_text = response.text
    except httpx.HTTPError as exc:
        raise WebSearchError(f"联网搜索失败：{exc}") from exc
    parsed = parse_ddg_html(html_text)
    results: list[dict[str, str]] = []
    seen: set[str] = set()
    for item in parsed:
        url = item["url"]
        if url in seen:
            continue
        seen.add(url)
        results.append(
            {
                "title": item["title"][:240],
                "url": url[:500],
                "snippet": item.get("snippet", "")[:600],
            }
        )
        if len(results) >= max_results:
            break
    return results


def _clean_bing_url(href: str) -> str:
    if "bing.com/ck/a" not in href:
        return href
    try:
        query = parse_qs(urlparse(href).query)
        encoded = (query.get("u") or [""])[0]
        if encoded.startswith("a1"):
            encoded = encoded[2:]
        import base64

        padded = encoded + "=" * (-len(encoded) % 4)
        return base64.urlsafe_b64decode(padded).decode("utf-8", errors="ignore")
    except Exception:
        return href


class _BingParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.results: list[dict[str, str]] = []
        self._algo_depth = 0
        self._current: dict[str, str] | None = None
        self._in_h2 = False
        self._in_title = False
        self._in_snippet = False
        self._buffer: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = {key: (value or "") for key, value in attrs}
        classes = attributes.get("class", "")
        if tag == "li":
            if self._algo_depth > 0:
                self._algo_depth += 1
            elif "b_algo" in classes.split():
                self._algo_depth = 1
                self._current = {"title": "", "url": "", "snippet": ""}
            return
        if self._algo_depth <= 0 or self._current is None:
            return
        if tag == "h2":
            self._in_h2 = True
        elif tag == "a" and self._in_h2 and not self._current["url"]:
            href = attributes.get("href", "")
            if href.startswith("http"):
                self._current["url"] = _clean_bing_url(href)
                self._in_title = True
                self._buffer = []
        elif tag == "p" and not self._current["snippet"] and not self._in_snippet:
            self._in_snippet = True
            self._buffer = []

    def handle_data(self, data: str) -> None:
        if self._in_title or self._in_snippet:
            self._buffer.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag == "li" and self._algo_depth > 0:
            self._algo_depth -= 1
            if self._algo_depth == 0 and self._current is not None:
                if self._current["title"] and self._current["url"]:
                    self.results.append(self._current)
                self._current = None
            return
        if self._algo_depth <= 0 or self._current is None:
            return
        if tag == "a" and self._in_title:
            self._current["title"] = _normalize_text("".join(self._buffer))
            self._in_title = False
            self._buffer = []
        elif tag == "p" and self._in_snippet:
            self._current["snippet"] = _normalize_text("".join(self._buffer))
            self._in_snippet = False
            self._buffer = []
        elif tag == "h2":
            self._in_h2 = False


def parse_bing_html(html_text: str) -> list[dict[str, str]]:
    parser = _BingParser()
    try:
        parser.feed(html_text)
    except Exception:
        pass
    return [
        item
        for item in parser.results
        if item.get("title") and item.get("url", "").startswith("http")
    ]


async def bing_search(
    query: str, max_results: int = 5, timeout: float = 12.0
) -> list[dict[str, str]]:
    query = query.strip()
    if not query:
        return []
    headers = {
        "User-Agent": USER_AGENT,
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    }
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            response = await client.get(
                BING_HTML_URL,
                params={"q": query, "setlang": "zh-Hans"},
                headers=headers,
            )
            response.raise_for_status()
            html_text = response.text
    except httpx.HTTPError as exc:
        raise WebSearchError(f"Bing 搜索失败：{exc}") from exc
    results: list[dict[str, str]] = []
    seen: set[str] = set()
    for item in parse_bing_html(html_text):
        url = item["url"]
        if "bing.com" in url or url in seen:
            continue
        seen.add(url)
        results.append(
            {
                "title": item["title"][:240],
                "url": url[:500],
                "snippet": item.get("snippet", "")[:600],
            }
        )
        if len(results) >= max_results:
            break
    return results


async def bing_rss_search(
    query: str, max_results: int = 5, timeout: float = 12.0
) -> list[dict[str, str]]:
    """Bing RSS search: no API key and much more stable than scraping HTML."""
    query = query.strip()
    if not query:
        return []
    headers = {
        "User-Agent": USER_AGENT,
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    }
    last_error: Exception | None = None
    for attempt in range(2):
        try:
            async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
                response = await client.get(
                    BING_HTML_URL,
                    params={"format": "rss", "q": query},
                    headers=headers,
                )
                response.raise_for_status()
            root = ET.fromstring(response.text)
            results: list[dict[str, str]] = []
            seen: set[str] = set()
            for item in root.findall(".//item"):
                title = _normalize_text(item.findtext("title") or "")
                url = (item.findtext("link") or "").strip()
                snippet = _normalize_text(item.findtext("description") or "")
                if not title or not url.startswith("http") or url in seen:
                    continue
                seen.add(url)
                results.append({"title": title[:240], "url": url[:500], "snippet": snippet[:600]})
                if len(results) >= max_results:
                    break
            return results
        except (httpx.HTTPError, ET.ParseError) as exc:
            last_error = exc
            if attempt == 0:
                continue
    raise WebSearchError(f"Bing RSS 搜索失败：{last_error}") from last_error


async def search_one(
    query: str, max_results: int = 5, timeout: float = 12.0
) -> list[dict[str, str]]:
    """Try Bing HTML first; fall back to DuckDuckGo when Bing has no results."""
    errors: list[str] = []
    for provider in (bing_rss_search, bing_search, ddg_search):
        try:
            results = await provider(query, max_results, timeout)
            if results:
                return results
        except WebSearchError as exc:
            errors.append(str(exc))
    if errors:
        raise WebSearchError("；".join(errors))
    return []


async def search_web(
    queries: list[str],
    max_results_per_query: int = 5,
    timeout: float = 12.0,
) -> dict[str, Any]:
    all_results: list[dict[str, str]] = []
    seen: set[str] = set()
    errors: list[str] = []
    query_rows: list[dict[str, Any]] = []
    for query in queries[:3]:
        cleaned = query.strip()
        if not cleaned:
            continue
        try:
            items = await search_one(cleaned, max_results_per_query, timeout)
            query_rows.append({"query": cleaned, "results": items, "error": None})
            for item in items:
                if item["url"] in seen:
                    continue
                seen.add(item["url"])
                all_results.append({**item, "query": cleaned})
        except WebSearchError as exc:
            query_rows.append({"query": cleaned, "results": [], "error": str(exc)})
            errors.append(str(exc))
    return {
        "queries": query_rows,
        "results": all_results[:12],
        "errors": errors,
    }
