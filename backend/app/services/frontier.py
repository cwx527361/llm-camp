"""Frontier Radar: curated 2026 frontier entries with read/save progress."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.serializers import iso
from app.db.models import FrontierProgress, Unit, utcnow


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
}

VALID_STATUSES = {"draft", "verified", "deprecated"}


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
    }


def _categories(entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    counts: dict[str, int] = {}
    for entry in entries:
        if entry.get("status") != "verified":
            continue
        category = str(entry.get("category", ""))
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


def list_entries(
    db: Session,
    content_dir: Path,
    *,
    category: str | None = None,
    status: str = "verified",
    min_relevance: int | None = None,
    tag: str | None = None,
    query: str | None = None,
) -> dict[str, Any]:
    entries = load_entries(content_dir)
    if status not in {"all", *VALID_STATUSES}:
        raise FrontierError(f"unknown frontier status: {status}", 422)
    progress = _progress_map(db)
    units = _unit_map(db, entries)
    all_verified = [entry for entry in entries if entry.get("status") == "verified"]

    filtered: list[dict[str, Any]] = []
    keyword = (query or "").strip().casefold()
    tag_key = (tag or "").strip()
    for entry in entries:
        if status != "all" and entry.get("status") != status:
            continue
        if category and entry.get("category") != category:
            continue
        if min_relevance is not None and int(entry.get("interview_relevance", 0)) < min_relevance:
            continue
        if tag_key and tag_key not in (entry.get("tags") or []):
            continue
        if keyword:
            haystack = " ".join(
                [
                    str(entry.get("title", "")),
                    str(entry.get("summary", "")),
                    str(entry.get("why_it_matters", "")),
                    str(entry.get("interview_angle", "")),
                    " ".join(str(t) for t in entry.get("tags") or []),
                ]
            ).casefold()
            if keyword not in haystack:
                continue
        filtered.append(entry)

    items = [
        _entry_payload(entry, progress.get(str(entry["id"])), units) for entry in filtered
    ]
    verified_ids = [str(entry["id"]) for entry in all_verified]
    read_count = sum(
        1
        for entry_id in verified_ids
        if progress.get(entry_id) is not None and progress[entry_id].read
    )
    saved_count = sum(
        1
        for entry_id in verified_ids
        if progress.get(entry_id) is not None and progress[entry_id].saved
    )
    return {
        "items": items,
        "total": len(items),
        "categories": _categories(entries),
        "stats": {
            "verified": len(all_verified),
            "draft": sum(1 for entry in entries if entry.get("status") == "draft"),
            "deprecated": sum(1 for entry in entries if entry.get("status") == "deprecated"),
            "read": read_count,
            "saved": saved_count,
        },
    }


def get_entry(db: Session, content_dir: Path, entry_id: str) -> dict[str, Any]:
    entries = load_entries(content_dir)
    entry = next((item for item in entries if str(item.get("id")) == entry_id), None)
    if entry is None:
        raise FrontierError(f"前沿条目不存在：{entry_id}", 404)
    progress = db.get(FrontierProgress, entry_id)
    units = _unit_map(db, [entry])
    payload = _entry_payload(entry, progress, units)
    related = [
        _entry_payload(other, db.get(FrontierProgress, str(other["id"])), units)
        for other in entries
        if other.get("id") != entry_id
        and other.get("status") == "verified"
        and set(other.get("linked_units") or []) & set(entry.get("linked_units") or [])
    ]
    payload["related"] = related[:3]
    return payload


def update_progress(
    db: Session,
    content_dir: Path,
    entry_id: str,
    *,
    read: bool | None = None,
    saved: bool | None = None,
) -> dict[str, Any]:
    entries = load_entries(content_dir)
    entry = next((item for item in entries if str(item.get("id")) == entry_id), None)
    if entry is None:
        raise FrontierError(f"前沿条目不存在：{entry_id}", 404)
    progress = db.get(FrontierProgress, entry_id)
    now = utcnow()
    if progress is None:
        progress = FrontierProgress(
            entry_id=entry_id, read=False, saved=False, updated_at=now
        )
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
    units = _unit_map(db, [entry])
    return _entry_payload(entry, progress, units)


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
