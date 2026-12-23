"""In-platform lesson content and progress helpers."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.serializers import iso
from app.db.models import LessonProgress


class LessonNotFoundError(LookupError):
    pass


def _read_yaml(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    return data if isinstance(data, dict) else {}


def _parse_markdown(text: str) -> tuple[dict[str, Any], str]:
    if not text.startswith("---"):
        raise ValueError("lesson missing YAML front matter")
    parts = text.split("---", 2)
    if len(parts) < 3:
        raise ValueError("lesson has unterminated YAML front matter")
    meta = yaml.safe_load(parts[1]) or {}
    if not isinstance(meta, dict):
        raise ValueError("lesson front matter must be a mapping")
    return meta, parts[2].strip()


def load_lessons(content_dir: Path) -> dict[str, dict[str, Any]]:
    """Return lessons keyed by module_id (which also equals lesson id)."""
    lesson_dir = content_dir / "lessons"
    lessons: dict[str, dict[str, Any]] = {}
    if not lesson_dir.exists():
        return lessons
    for path in sorted(lesson_dir.glob("*.md")):
        meta, body = _parse_markdown(path.read_text(encoding="utf-8"))
        module_id = str(meta.get("module_id") or meta.get("id"))
        record = {
            "id": str(meta.get("id") or module_id),
            "module_id": module_id,
            "title": str(meta.get("title", module_id)),
            "summary": str(meta.get("summary", "")),
            "est_minutes": int(meta.get("est_minutes", 20)),
            "objectives": [str(item) for item in (meta.get("objectives") or [])],
            "source_ids": [str(item) for item in (meta.get("source_ids") or [])],
            "version": int(meta.get("version", 1)),
            "content_md": body,
        }
        lessons[module_id] = record
    return lessons


def progress_dict(progress: LessonProgress | None) -> dict[str, Any]:
    if progress is None:
        return {"status": "not_started", "completed_at": None, "updated_at": None}
    return {
        "status": progress.status,
        "completed_at": iso(progress.completed_at),
        "updated_at": iso(progress.updated_at),
    }


def lesson_progress_map(db: Session) -> dict[str, LessonProgress]:
    rows = db.scalars(select(LessonProgress)).all()
    return {row.lesson_id: row for row in rows}


def _ordered_lesson_ids(content_dir: Path) -> list[str]:
    curriculum = _read_yaml(content_dir / "curriculum.yaml")
    stages = sorted(curriculum.get("stages") or [], key=lambda item: item.get("order", 0))
    ids: list[str] = []
    for stage in stages:
        for module in stage.get("modules") or []:
            if module.get("id"):
                ids.append(str(module["id"]))
    return ids


def get_lesson_detail(
    db: Session, content_dir: Path, lesson_id: str
) -> dict[str, Any]:
    lessons = load_lessons(content_dir)
    record = lessons.get(lesson_id)
    if record is None:
        record = next(
            (item for item in lessons.values() if item["id"] == lesson_id), None
        )
    if record is None:
        raise LessonNotFoundError(f"lesson not found: {lesson_id}")

    curriculum = _read_yaml(content_dir / "curriculum.yaml")
    stage_out: dict[str, Any] | None = None
    module_out: dict[str, Any] | None = None
    module_id = record["module_id"]
    for stage in curriculum.get("stages") or []:
        for module in stage.get("modules") or []:
            if str(module.get("id")) == module_id:
                stage_out = stage
                module_out = module
                break
        if module_out is not None:
            break

    resources_file = _read_yaml(content_dir / "resources.yaml")
    resources_by_id = {
        str(item["id"]): item for item in (resources_file.get("resources") or [])
    }
    source_ids = list(record["source_ids"])
    if module_out is not None:
        for rid in module_out.get("resource_ids") or []:
            if str(rid) not in source_ids:
                source_ids.append(str(rid))
    resources = [resources_by_id[rid] for rid in source_ids if rid in resources_by_id]

    ordered_ids = _ordered_lesson_ids(content_dir)
    lesson_ids = [rid for rid in ordered_ids if rid in lessons]
    current_id = module_id
    position = lesson_ids.index(current_id) if current_id in lesson_ids else -1
    prev_lesson = None
    if position > 0:
        prev_record = lessons[lesson_ids[position - 1]]
        prev_lesson = {"id": prev_record["id"], "title": prev_record["title"]}
    next_lesson = None
    if 0 <= position < len(lesson_ids) - 1:
        next_record = lessons[lesson_ids[position + 1]]
        next_lesson = {"id": next_record["id"], "title": next_record["title"]}

    progress_row = progress_map_for_lesson(db, record["id"])
    stage_payload = (
        {
            "id": stage_out.get("id"),
            "title": stage_out.get("title"),
            "short_title": stage_out.get("short_title", stage_out.get("title")),
            "icon": stage_out.get("icon", ""),
            "order": stage_out.get("order"),
        }
        if stage_out
        else None
    )
    module_payload = (
        {
            "id": module_out.get("id"),
            "title": module_out.get("title"),
            "kind": module_out.get("kind", "core"),
            "summary": module_out.get("summary", ""),
            "est_minutes": module_out.get("est_minutes", 20),
            "outcomes": module_out.get("outcomes") or [],
            "practice": module_out.get("practice"),
        }
        if module_out
        else None
    )

    return {
        **record,
        "progress": progress_dict(progress_row),
        "stage": stage_payload,
        "module": module_payload,
        "resources": resources,
        "prev_lesson": prev_lesson,
        "next_lesson": next_lesson,
    }


def progress_map_for_lesson(db: Session, lesson_id: str) -> LessonProgress | None:
    return db.get(LessonProgress, lesson_id)
