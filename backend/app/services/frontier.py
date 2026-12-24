"""Frontier Radar: curated entries, live subscriptions and fetched summaries."""

from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, sessionmaker

from app.api.serializers import iso
from app.db.models import (
    FrontierFetchedItem,
    FrontierProgress,
    FrontierSubscription,
    Unit,
    utcnow,
)
from app.services import frontier_search


class FrontierError(ValueError):
    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


CATEGORY_LABELS: dict[str, str] = {
    "architecture": "架构",
    "training": "训练",
    "inference": "推理",
    "agent": "Agent",
    "eval": "评测",
    "safety": "安全",
    "data": "数据",
    "discovered": "新发现",
}

VALID_STATUSES = {"draft", "verified", "deprecated"}
ALLOWED_SOURCES = {"arxiv", "hackernews"}
SOURCE_LABELS = {"arxiv": "arXiv", "hackernews": "Hacker News"}

logger = logging.getLogger(__name__)


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo is not None else value.replace(tzinfo=UTC)


def load_entries(content_dir: Path) -> list[dict[str, Any]]:
    directory = content_dir / "frontier"
    entries: list[dict[str, Any]] = []
    if not directory.exists():
        return entries
    for path in sorted(directory.glob("*.yaml")):
        try:
            data = yaml.safe_load(path.read_text(encoding="utf-8"))
        except yaml.YAMLError as exc:
            raise FrontierError(f"invalid frontier file {path.name}: {exc}", 500) from exc
        raw_entries = data.get("entries") if isinstance(data, dict) else data
        if not isinstance(raw_entries, list):
            continue
        entries.extend(item for item in raw_entries if isinstance(item, dict))
    entries.sort(
        key=lambda item: (str(item.get("date", "")), str(item.get("id", ""))),
        reverse=True,
    )
    return entries


def _progress_map(db: Session) -> dict[str, FrontierProgress]:
    rows = db.scalars(select(FrontierProgress)).all()
    return {row.entry_id: row for row in rows}


def _unit_map(db: Session, entry_list: list[dict[str, Any]]) -> dict[str, dict[str, str]]:
    ids = {str(uid) for entry in entry_list for uid in entry.get("linked_units") or []}
    if not ids:
        return {}
    units = db.scalars(select(Unit).where(Unit.id.in_(ids))).all()
    return {
        unit.id: {"id": unit.id, "slug": unit.slug, "title": unit.title}
        for unit in units
    }


def _entry_payload(
    entry: dict[str, Any],
    progress: FrontierProgress | None,
    units: dict[str, dict[str, str]],
) -> dict[str, Any]:
    category = str(entry.get("category", ""))
    linked_ids = [str(uid) for uid in entry.get("linked_units") or []]
    return {
        "id": entry["id"],
        "title": entry.get("title", ""),
        "date": str(entry.get("date", "")),
        "category": category,
        "category_name": CATEGORY_LABELS.get(category, category),
        "source_type": entry.get("source_type", "paper"),
        "source_url": entry.get("source_url", ""),
        "additional_sources": list(entry.get("additional_sources") or []),
        "summary": entry.get("summary", ""),
        "why_it_matters": entry.get("why_it_matters", ""),
        "interview_angle": entry.get("interview_angle", ""),
        "interview_relevance": int(entry.get("interview_relevance", 3)),
        "linked_units": linked_ids,
        "linked_units_info": [units[uid] for uid in linked_ids if uid in units],
        "tags": list(entry.get("tags") or []),
        "status": entry.get("status", "draft"),
        "verified_at": entry.get("verified_at"),
        "added_by": entry.get("added_by", ""),
        "read": bool(progress.read) if progress else False,
        "saved": bool(progress.saved) if progress else False,
        "read_at": iso(progress.read_at) if progress else None,
        "saved_at": iso(progress.saved_at) if progress else None,
        "origin": "curated",
        "subscription_id": None,
        "external_id": None,
        "keyword": None,
        "authors": [],
        "fetched_at": None,
    }


def _fetched_payload(
    item: FrontierFetchedItem, progress: FrontierProgress | None
) -> dict[str, Any]:
    category = item.category if item.category in CATEGORY_LABELS else "discovered"
    keyword = item.keyword
    source_label = SOURCE_LABELS.get(item.source, item.source)
    return {
        "id": item.id,
        "title": item.title,
        "date": item.published_date or (iso(item.fetched_at) or "")[:10],
        "category": category,
        "category_name": CATEGORY_LABELS.get(category, category),
        "source_type": item.source_type,
        "source_url": item.url,
        "additional_sources": [],
        "summary": item.summary,
        "why_it_matters": (
            f"由订阅关键词「{keyword}」自动检索自 {source_label}，卡片为原文摘要的自动整理；"
            "等待你精读并人工核验，不代替原文。"
        ),
        "interview_angle": (
            f"围绕「{keyword}」：它解决什么问题、相比已有方法改了什么、可能在哪失效？"
            "打开原文核对后再形成面试回答。"
        ),
        "interview_relevance": 3,
        "linked_units": [],
        "linked_units_info": [],
        "tags": list(item.tags or []),
        "status": "live",
        "verified_at": None,
        "added_by": f"auto:{item.source}",
        "read": bool(progress.read) if progress else False,
        "saved": bool(progress.saved) if progress else False,
        "read_at": iso(progress.read_at) if progress else None,
        "saved_at": iso(progress.saved_at) if progress else None,
        "origin": "discovered",
        "subscription_id": item.subscription_id,
        "external_id": item.external_id,
        "keyword": keyword,
        "authors": list(item.authors or []),
        "fetched_at": iso(item.fetched_at),
    }


def _categories(
    entries: list[dict[str, Any]], fetched: list[FrontierFetchedItem]
) -> list[dict[str, Any]]:
    counts: dict[str, int] = {}
    for entry in entries:
        if entry.get("status") == "verified":
            category = str(entry.get("category", ""))
            counts[category] = counts.get(category, 0) + 1
    for item in fetched:
        category = item.category if item.category in CATEGORY_LABELS else "discovered"
        counts[category] = counts.get(category, 0) + 1
    return [
        {
            "id": category,
            "name": CATEGORY_LABELS.get(category, category),
            "count": counts[category],
        }
        for category in CATEGORY_LABELS
        if category in counts
    ]


def _list_fetched(db: Session) -> list[FrontierFetchedItem]:
    return list(
        db.scalars(
            select(FrontierFetchedItem).order_by(
                FrontierFetchedItem.fetched_at.desc(), FrontierFetchedItem.id
            )
        ).all()
    )


def list_entries(
    db: Session,
    content_dir: Path,
    *,
    category: str | None = None,
    status: str = "active",
    min_relevance: int | None = None,
    tag: str | None = None,
    query: str | None = None,
) -> dict[str, Any]:
    entries = load_entries(content_dir)
    if status not in {"active", "all", "live", *VALID_STATUSES}:
        raise FrontierError(f"unknown frontier status: {status}", 422)
    progress = _progress_map(db)
    fetched = _list_fetched(db)
    units = _unit_map(db, entries)
    all_verified = [entry for entry in entries if entry.get("status") == "verified"]

    payloads: list[dict[str, Any]] = []
    if status in {"active", "all", "verified"}:
        for entry in entries:
            if entry.get("status") == "verified":
                payloads.append(
                    _entry_payload(entry, progress.get(str(entry["id"])), units)
                )
    if status in {"draft", "deprecated"}:
        for entry in entries:
            if entry.get("status") == status:
                payloads.append(
                    _entry_payload(entry, progress.get(str(entry["id"])), units)
                )
    if status == "all":
        for entry in entries:
            if entry.get("status") != "verified":
                payloads.append(
                    _entry_payload(entry, progress.get(str(entry["id"])), units)
                )
    if status in {"active", "all", "live"}:
        payloads.extend(
            _fetched_payload(item, progress.get(item.id)) for item in fetched
        )

    keyword = (query or "").strip().casefold()
    tag_key = (tag or "").strip()
    filtered: list[dict[str, Any]] = []
    for payload in payloads:
        if category and payload["category"] != category:
            continue
        if min_relevance is not None and int(payload["interview_relevance"]) < min_relevance:
            continue
        if tag_key and tag_key not in (payload.get("tags") or []):
            continue
        if keyword:
            haystack = " ".join(
                [
                    str(payload.get("title", "")),
                    str(payload.get("summary", "")),
                    str(payload.get("why_it_matters", "")),
                    str(payload.get("interview_angle", "")),
                    " ".join(str(t) for t in payload.get("tags") or []),
                ]
            ).casefold()
            if keyword not in haystack:
                continue
        filtered.append(payload)
    filtered.sort(
        key=lambda item: (str(item.get("date", "")), str(item.get("id", ""))),
        reverse=True,
    )

    verified_ids = [str(entry["id"]) for entry in all_verified]
    active_ids = verified_ids + [item.id for item in fetched]
    read_count = sum(
        1
        for entry_id in active_ids
        if progress.get(entry_id) is not None and progress[entry_id].read
    )
    saved_count = sum(
        1
        for entry_id in active_ids
        if progress.get(entry_id) is not None and progress[entry_id].saved
    )
    return {
        "items": filtered,
        "total": len(filtered),
        "categories": _categories(entries, fetched),
        "stats": {
            "verified": len(all_verified),
            "draft": sum(1 for entry in entries if entry.get("status") == "draft"),
            "deprecated": sum(1 for entry in entries if entry.get("status") == "deprecated"),
            "live": len(fetched),
            "read": read_count,
            "saved": saved_count,
        },
    }


def _find_curated(content_dir: Path, entry_id: str) -> dict[str, Any] | None:
    return next(
        (entry for entry in load_entries(content_dir) if str(entry.get("id")) == entry_id),
        None,
    )


def _payload_for(
    db: Session, content_dir: Path, entry_id: str, include_related: bool = False
) -> dict[str, Any]:
    progress = db.get(FrontierProgress, entry_id)
    entry = _find_curated(content_dir, entry_id)
    if entry is not None:
        units = _unit_map(db, [entry])
        payload = _entry_payload(entry, progress, units)
        if include_related:
            entries = load_entries(content_dir)
            related = [
                _entry_payload(other, db.get(FrontierProgress, str(other["id"])), units)
                for other in entries
                if other.get("id") != entry_id
                and other.get("status") == "verified"
                and set(other.get("linked_units") or []) & set(entry.get("linked_units") or [])
            ]
            payload["related"] = related[:3]
        return payload
    fetched = db.get(FrontierFetchedItem, entry_id)
    if fetched is not None:
        payload = _fetched_payload(fetched, progress)
        if include_related:
            payload["related"] = []
        return payload
    raise FrontierError(f"前沿条目不存在：{entry_id}", 404)


def get_entry(db: Session, content_dir: Path, entry_id: str) -> dict[str, Any]:
    return _payload_for(db, content_dir, entry_id, include_related=True)


def update_progress(
    db: Session,
    content_dir: Path,
    entry_id: str,
    *,
    read: bool | None = None,
    saved: bool | None = None,
) -> dict[str, Any]:
    if (
        _find_curated(content_dir, entry_id) is None
        and db.get(FrontierFetchedItem, entry_id) is None
    ):
        raise FrontierError(f"前沿条目不存在：{entry_id}", 404)
    progress = db.get(FrontierProgress, entry_id)
    now = utcnow()
    if progress is None:
        progress = FrontierProgress(entry_id=entry_id, read=False, saved=False, updated_at=now)
    if read is not None:
        progress.read = bool(read)
        progress.read_at = now if read else None
    elif saved is None:
        progress.read = True
        progress.read_at = now
    if saved is not None:
        progress.saved = bool(saved)
        progress.saved_at = now if saved else None
    progress.updated_at = now
    db.add(progress)
    db.commit()
    db.refresh(progress)
    return _payload_for(db, content_dir, entry_id)


def related_for_unit(
    db: Session, content_dir: Path, unit_id: str
) -> list[dict[str, Any]]:
    entries = [
        entry
        for entry in load_entries(content_dir)
        if entry.get("status") == "verified"
        and unit_id in (entry.get("linked_units") or [])
    ]
    entries.sort(
        key=lambda entry: (
            int(entry.get("interview_relevance", 0)),
            str(entry.get("date", "")),
        ),
        reverse=True,
    )
    progress = _progress_map(db)
    result = []
    for entry in entries[:6]:
        row = progress.get(str(entry["id"]))
        result.append(
            {
                "id": entry["id"],
                "title": entry.get("title", ""),
                "date": str(entry.get("date", "")),
                "category": entry.get("category", ""),
                "category_name": CATEGORY_LABELS.get(
                    str(entry.get("category", "")), str(entry.get("category", ""))
                ),
                "interview_relevance": int(entry.get("interview_relevance", 3)),
                "interview_angle": entry.get("interview_angle", ""),
                "summary": entry.get("summary", ""),
                "read": bool(row.read) if row else False,
                "saved": bool(row.saved) if row else False,
            }
        )
    return result


# ---------------------------------------------------------------------------
# Keyword subscriptions and refresh jobs


def _validated_sources(sources: list[str] | None) -> list[str]:
    if sources is None:
        return ["arxiv"]
    cleaned = [source for source in dict.fromkeys(sources) if source in ALLOWED_SOURCES]
    if not cleaned:
        raise FrontierError("至少选择一个检索来源（arxiv / hackernews）", 422)
    return cleaned


def _subscription_dict(sub: FrontierSubscription, now: datetime | None = None) -> dict[str, Any]:
    now = now or utcnow()
    next_run: datetime | None = None
    due = False
    if sub.enabled:
        last = _aware(sub.last_run_at)
        if last is None:
            due = True
            next_run = now
        else:
            next_run = last + timedelta(minutes=sub.interval_minutes)
            due = next_run <= now
    return {
        "id": sub.id,
        "keyword": sub.keyword,
        "sources": list(sub.sources or []),
        "interval_minutes": sub.interval_minutes,
        "max_results": sub.max_results,
        "enabled": sub.enabled,
        "last_run_at": iso(sub.last_run_at),
        "last_status": sub.last_status,
        "last_error": sub.last_error,
        "last_fetched_count": sub.last_fetched_count,
        "next_run_at": iso(next_run),
        "due": due,
        "created_at": iso(sub.created_at),
        "updated_at": iso(sub.updated_at),
    }


def _get_subscription(db: Session, subscription_id: str) -> FrontierSubscription:
    sub = db.get(FrontierSubscription, subscription_id)
    if sub is None:
        raise FrontierError(f"订阅不存在：{subscription_id}", 404)
    return sub


def list_subscriptions(db: Session) -> dict[str, Any]:
    now = utcnow()
    subs = list(
        db.scalars(
            select(FrontierSubscription).order_by(FrontierSubscription.created_at)
        ).all()
    )
    return {
        "items": [_subscription_dict(sub, now) for sub in subs],
        "total": len(subs),
    }


def create_subscription(
    db: Session,
    *,
    keyword: str,
    sources: list[str] | None = None,
    interval_minutes: int = 360,
    max_results: int = 6,
    enabled: bool = True,
) -> dict[str, Any]:
    keyword = keyword.strip()
    if not keyword:
        raise FrontierError("关键词不能为空", 422)
    if len(keyword) > 80:
        raise FrontierError("关键词过长（最多 80 字符）", 422)
    if not (15 <= interval_minutes <= 43200):
        raise FrontierError("刷新间隔需在 15 分钟到 30 天之间", 422)
    if not (1 <= max_results <= 20):
        raise FrontierError("每次抓取数量需在 1–20 之间", 422)
    now = utcnow()
    sub = FrontierSubscription(
        id=str(uuid.uuid4()),
        keyword=keyword,
        sources=_validated_sources(sources),
        interval_minutes=interval_minutes,
        max_results=max_results,
        enabled=enabled,
        created_at=now,
        updated_at=now,
    )
    db.add(sub)
    db.commit()
    db.refresh(sub)
    return _subscription_dict(sub)


def update_subscription(
    db: Session, subscription_id: str, fields: dict[str, Any]
) -> dict[str, Any]:
    sub = _get_subscription(db, subscription_id)
    if "keyword" in fields and fields["keyword"] is not None:
        keyword = str(fields["keyword"]).strip()
        if not keyword or len(keyword) > 80:
            raise FrontierError("关键词不能为空且最多 80 字符", 422)
        sub.keyword = keyword
    if "sources" in fields and fields["sources"] is not None:
        sub.sources = _validated_sources(list(fields["sources"]))
    if "interval_minutes" in fields and fields["interval_minutes"] is not None:
        interval = int(fields["interval_minutes"])
        if not (15 <= interval <= 43200):
            raise FrontierError("刷新间隔需在 15 分钟到 30 天之间", 422)
        sub.interval_minutes = interval
    if "max_results" in fields and fields["max_results"] is not None:
        max_results = int(fields["max_results"])
        if not (1 <= max_results <= 20):
            raise FrontierError("每次抓取数量需在 1–20 之间", 422)
        sub.max_results = max_results
    if "enabled" in fields and fields["enabled"] is not None:
        sub.enabled = bool(fields["enabled"])
    sub.updated_at = utcnow()
    db.add(sub)
    db.commit()
    db.refresh(sub)
    return _subscription_dict(sub)


def delete_subscription(db: Session, subscription_id: str) -> None:
    sub = _get_subscription(db, subscription_id)
    db.execute(
        delete(FrontierFetchedItem).where(
            FrontierFetchedItem.subscription_id == subscription_id
        )
    )
    db.delete(sub)
    db.commit()


async def refresh_subscription(
    db: Session,
    subscription: FrontierSubscription,
    *,
    timeout: float = 15.0,
) -> dict[str, Any]:
    now = utcnow()
    items, errors = await frontier_search.search_external(
        subscription.keyword,
        list(subscription.sources or ["arxiv"]),
        subscription.max_results,
        timeout,
    )
    new_count = 0
    for normalized in items:
        item_id = str(normalized["id"])
        existing = db.get(FrontierFetchedItem, item_id)
        if existing is None:
            db.add(
                FrontierFetchedItem(
                    id=item_id,
                    subscription_id=subscription.id,
                    keyword=subscription.keyword,
                    source=str(normalized["source"]),
                    external_id=str(normalized["external_id"]),
                    title=str(normalized["title"]),
                    url=str(normalized["url"]),
                    summary=str(normalized["summary"]),
                    authors=list(normalized.get("authors") or []),
                    published_date=str(normalized["published_date"]),
                    category=str(normalized["category"]),
                    source_type=str(normalized["source_type"]),
                    tags=list(normalized["tags"]),
                    raw=dict(normalized.get("raw") or {}),
                    fetched_at=now,
                    created_at=now,
                )
            )
            new_count += 1
        else:
            existing.subscription_id = subscription.id
            existing.keyword = subscription.keyword
            existing.title = str(normalized["title"])
            existing.url = str(normalized["url"])
            existing.summary = str(normalized["summary"])
            existing.authors = list(normalized.get("authors") or [])
            existing.published_date = str(normalized["published_date"])
            existing.category = str(normalized["category"])
            existing.source_type = str(normalized["source_type"])
            existing.tags = list(normalized["tags"])
            existing.raw = dict(normalized.get("raw") or {})
            existing.fetched_at = now
            db.add(existing)
    if errors and not items:
        subscription.last_status = "error"
    elif errors:
        subscription.last_status = "partial"
    else:
        subscription.last_status = "ok"
    subscription.last_error = "; ".join(errors)[:2000] if errors else None
    subscription.last_fetched_count = len(items)
    subscription.last_run_at = now
    subscription.updated_at = now
    db.add(subscription)
    db.commit()
    db.refresh(subscription)
    return {
        "subscription": _subscription_dict(subscription),
        "fetched_count": len(items),
        "new_count": new_count,
        "errors": errors,
    }


async def refresh_subscription_by_id(
    db: Session, subscription_id: str, *, timeout: float = 15.0
) -> dict[str, Any]:
    subscription = _get_subscription(db, subscription_id)
    return await refresh_subscription(db, subscription, timeout=timeout)


async def refresh_due_subscriptions(
    db: Session,
    *,
    content_dir: Path | None = None,
    timeout: float = 15.0,
    now: datetime | None = None,
) -> list[dict[str, Any]]:
    now = now or utcnow()
    subs = list(
        db.scalars(
            select(FrontierSubscription)
            .where(FrontierSubscription.enabled.is_(True))
            .order_by(FrontierSubscription.created_at)
        ).all()
    )
    results: list[dict[str, Any]] = []
    for sub in subs:
        last = _aware(sub.last_run_at)
        if last is not None and last + timedelta(minutes=sub.interval_minutes) > now:
            continue
        result = await refresh_subscription(db, sub, timeout=timeout)
        results.append({"subscription_id": sub.id, **result})
    return results


async def run_frontier_scheduler(
    session_factory: sessionmaker[Session],
    content_dir: Path,
    *,
    interval_seconds: int = 60,
    timeout: float = 15.0,
) -> None:
    while True:
        try:
            with session_factory() as session:
                results = await refresh_due_subscriptions(
                    session, content_dir=content_dir, timeout=timeout
                )
                if results:
                    logger.info("frontier scheduler refreshed %d subscription(s)", len(results))
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("frontier scheduler loop failed")
        await asyncio.sleep(interval_seconds)
