"""File-backed personal knowledge vault with SQLite search/link projection."""

from __future__ import annotations

import hashlib
import os
import re
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.serializers import iso
from app.db.models import KnowledgeLink, KnowledgeNote, utcnow

WIKI_LINK_RE = re.compile(r"\[\[([^\[\]]+?)\]\]")


class KnowledgeNotFoundError(LookupError):
    pass


class KnowledgeValidationError(ValueError):
    pass


def _notes_dir(vault_dir: Path) -> Path:
    return Path(vault_dir) / "notes"


def _clean_list(value: Any) -> list[str]:
    if isinstance(value, str):
        raw_items = [item.strip() for item in value.split(",")]
    elif isinstance(value, (list, tuple)):
        raw_items = [str(item).strip() for item in value]
    else:
        raw_items = []
    result: list[str] = []
    for item in raw_items:
        if item and item not in result:
            result.append(item)
    return result


def _content_hash(
    title: str, content_md: str, tags: list[str], source_refs: list[str]
) -> str:
    raw = "\x1f".join(
        [title, content_md, ",".join(tags), ",".join(source_refs)]
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _coerce_datetime(value: Any, fallback: datetime) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo is not None else value.replace(tzinfo=UTC)
    if isinstance(value, str) and value.strip():
        try:
            parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        except ValueError:
            return fallback
        return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=UTC)
    return fallback


def _parse_note_file(path: Path) -> dict[str, Any]:
    text = path.read_text(encoding="utf-8")
    meta: dict[str, Any] = {}
    body = text
    if text.startswith("---"):
        parts = text.split("---", 2)
        if len(parts) == 3:
            try:
                loaded = yaml.safe_load(parts[1]) or {}
            except yaml.YAMLError as exc:
                raise KnowledgeValidationError(
                    f"invalid front matter in {path.name}: {exc}"
                ) from exc
            if isinstance(loaded, dict):
                meta = loaded
            body = parts[2]
    now = utcnow()
    note_id = str(meta.get("id") or path.stem)
    title = str(meta.get("title") or "未命名笔记").strip() or "未命名笔记"
    content_md = body.strip()
    tags = _clean_list(meta.get("tags"))
    source_refs = _clean_list(meta.get("source_refs"))
    return {
        "id": note_id,
        "title": title,
        "content_md": content_md,
        "tags": tags,
        "source_refs": source_refs,
        "content_hash": _content_hash(title, content_md, tags, source_refs),
        "created_at": _coerce_datetime(meta.get("created_at"), now),
        "updated_at": _coerce_datetime(meta.get("updated_at"), now),
    }


def _front_matter(note: KnowledgeNote) -> str:
    data = {
        "id": note.id,
        "title": note.title,
        "tags": list(note.tags or []),
        "source_refs": list(note.source_refs or []),
        "created_at": note.created_at.isoformat(),
        "updated_at": note.updated_at.isoformat(),
    }
    return yaml.safe_dump(
        data, allow_unicode=True, sort_keys=False, default_flow_style=False
    )


def _write_note_file(vault_dir: Path, note: KnowledgeNote) -> Path:
    directory = _notes_dir(vault_dir)
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"{note.id}.md"
    content = note.content_md.strip()
    body = f"{content}\n" if content else ""
    text = f"---\n{_front_matter(note)}---\n\n{body}"
    tmp = directory / f".{note.id}.md.tmp"
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)
    return path


def _note_file(vault_dir: Path, note_id: str) -> Path:
    return _notes_dir(vault_dir) / f"{note_id}.md"


def extract_link_titles(content_md: str) -> list[str]:
    titles: list[str] = []
    for match in WIKI_LINK_RE.finditer(content_md):
        raw = match.group(1)
        target = raw.split("|", 1)[0].split("#", 1)[0].strip()
        if target and target not in titles:
            titles.append(target)
    return titles


def rebuild_links(db: Session) -> int:
    db.execute(delete(KnowledgeLink))
    notes = list(db.scalars(select(KnowledgeNote)).all())
    by_title = {note.title.casefold(): note.id for note in notes}
    seen: set[tuple[str, str]] = set()
    created = 0
    for note in notes:
        for target in extract_link_titles(note.content_md):
            target_id = by_title.get(target.casefold())
            key = (note.id, target_id or f"raw:{target.casefold()}")
            if key in seen:
                continue
            seen.add(key)
            db.add(
                KnowledgeLink(
                    from_note_id=note.id, to_note_id=target_id, raw_title=target
                )
            )
            created += 1
    return created


def _note_summary(note: KnowledgeNote) -> dict[str, Any]:
    excerpt = " ".join(note.content_md.split())[:180]
    return {
        "id": note.id,
        "title": note.title,
        "tags": list(note.tags or []),
        "source_refs": list(note.source_refs or []),
        "excerpt": excerpt,
        "created_at": iso(note.created_at),
        "updated_at": iso(note.updated_at),
    }


def _note_detail(db: Session, note: KnowledgeNote) -> dict[str, Any]:
    outgoing_rows = db.scalars(
        select(KnowledgeLink)
        .where(KnowledgeLink.from_note_id == note.id)
        .order_by(KnowledgeLink.id)
    ).all()
    outgoing = [
        {
            "raw_title": row.raw_title,
            "to_note_id": row.to_note_id,
            "resolved": row.to_note_id is not None,
        }
        for row in outgoing_rows
    ]
    backlinks = db.scalars(
        select(KnowledgeNote)
        .join(KnowledgeLink, KnowledgeLink.from_note_id == KnowledgeNote.id)
        .where(KnowledgeLink.to_note_id == note.id)
        .order_by(KnowledgeNote.updated_at.desc())
        .distinct()
    ).all()
    return {
        **_note_summary(note),
        "content_md": note.content_md,
        "links": outgoing,
        "backlinks": [{"id": item.id, "title": item.title} for item in backlinks],
    }


def list_notes(
    db: Session, query: str = "", tag: str = ""
) -> dict[str, Any]:
    notes = list(
        db.scalars(
            select(KnowledgeNote).order_by(KnowledgeNote.updated_at.desc())
        ).all()
    )
    keyword = query.strip().casefold()
    tag_key = tag.strip()
    filtered: list[KnowledgeNote] = []
    for note in notes:
        if tag_key and tag_key not in (note.tags or []):
            continue
        if keyword:
            haystack = " ".join(
                [note.title, note.content_md, *list(note.tags or [])]
            ).casefold()
            if keyword not in haystack:
                continue
        filtered.append(note)
    all_tags = sorted({t for note in notes for t in (note.tags or [])})
    return {
        "items": [_note_summary(note) for note in filtered],
        "total": len(filtered),
        "tags": all_tags,
    }


def get_note(db: Session, note_id: str) -> dict[str, Any]:
    note = db.get(KnowledgeNote, note_id)
    if note is None:
        raise KnowledgeNotFoundError(f"note not found: {note_id}")
    return _note_detail(db, note)


def create_note(db: Session, vault_dir: Path, payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title") or "").strip()
    if not title:
        raise KnowledgeValidationError("title is required")
    now = utcnow()
    content_md = str(payload.get("content_md") or "")
    tags = _clean_list(payload.get("tags"))
    source_refs = _clean_list(payload.get("source_refs"))
    note = KnowledgeNote(
        id=f"k-{uuid.uuid4().hex[:12]}",
        title=title,
        content_md=content_md,
        tags=tags,
        source_refs=source_refs,
        content_hash=_content_hash(title, content_md, tags, source_refs),
        created_at=now,
        updated_at=now,
    )
    _write_note_file(vault_dir, note)
    db.add(note)
    db.flush()
    rebuild_links(db)
    db.commit()
    db.refresh(note)
    return _note_detail(db, note)


def update_note(
    db: Session, vault_dir: Path, note_id: str, payload: dict[str, Any]
) -> dict[str, Any]:
    note = db.get(KnowledgeNote, note_id)
    if note is None:
        raise KnowledgeNotFoundError(f"note not found: {note_id}")
    if "title" in payload:
        title = str(payload.get("title") or "").strip()
        if not title:
            raise KnowledgeValidationError("title is required")
        note.title = title
    if "content_md" in payload:
        note.content_md = str(payload.get("content_md") or "")
    if "tags" in payload:
        note.tags = _clean_list(payload.get("tags"))
    if "source_refs" in payload:
        note.source_refs = _clean_list(payload.get("source_refs"))
    note.updated_at = utcnow()
    note.content_hash = _content_hash(
        note.title,
        note.content_md,
        list(note.tags or []),
        list(note.source_refs or []),
    )
    _write_note_file(vault_dir, note)
    db.flush()
    rebuild_links(db)
    db.commit()
    db.refresh(note)
    return _note_detail(db, note)


def delete_note(db: Session, vault_dir: Path, note_id: str) -> None:
    note = db.get(KnowledgeNote, note_id)
    if note is None:
        raise KnowledgeNotFoundError(f"note not found: {note_id}")
    _note_file(vault_dir, note.id).unlink(missing_ok=True)
    db.delete(note)
    db.flush()
    rebuild_links(db)
    db.commit()


def sync_vault(db: Session, vault_dir: Path) -> dict[str, int]:
    directory = _notes_dir(vault_dir)
    records: list[dict[str, Any]] = []
    if directory.exists():
        for path in sorted(directory.glob("*.md")):
            records.append(_parse_note_file(path))
    existing = {
        note.id: note for note in db.scalars(select(KnowledgeNote)).all()
    }
    seen: set[str] = set()
    for record in records:
        note = existing.get(record["id"])
        if note is None:
            note = KnowledgeNote(
                id=record["id"],
                title=record["title"],
                content_md=record["content_md"],
                tags=record["tags"],
                source_refs=record["source_refs"],
                content_hash=record["content_hash"],
                created_at=record["created_at"],
                updated_at=record["updated_at"],
            )
            db.add(note)
        else:
            note.title = record["title"]
            note.content_md = record["content_md"]
            note.tags = record["tags"]
            note.source_refs = record["source_refs"]
            note.content_hash = record["content_hash"]
            note.created_at = record["created_at"]
            note.updated_at = record["updated_at"]
        seen.add(record["id"])
    for note_id, note in existing.items():
        if note_id not in seen:
            db.delete(note)
    db.flush()
    links = rebuild_links(db)
    db.commit()
    return {"notes": len(seen), "links": links}
