from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.db.models import LessonProgress, utcnow
from app.db.session import get_db
from app.services.lessons import (
    LessonNotFoundError,
    get_lesson_detail,
    load_lessons,
    progress_dict,
)

router = APIRouter(tags=["lessons"])


def _content_dir(request: Request) -> Path:
    return request.app.state.settings.content_dir


def _resolve_lesson(request: Request, lesson_id: str) -> dict[str, Any]:
    try:
        records = load_lessons(_content_dir(request))
    except (ValueError, OSError) as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    record = records.get(lesson_id) or next(
        (item for item in records.values() if item["id"] == lesson_id), None
    )
    if record is None:
        raise HTTPException(status_code=404, detail=f"lesson not found: {lesson_id}")
    return record


@router.get("/lessons/{lesson_id}")
def get_lesson(
    lesson_id: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        return get_lesson_detail(db, _content_dir(request), lesson_id)
    except LessonNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except (ValueError, OSError) as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/lessons/{lesson_id}/complete")
def complete_lesson(
    lesson_id: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    record = _resolve_lesson(request, lesson_id)
    canonical = record["id"]
    now = utcnow()
    progress = db.get(LessonProgress, canonical)
    if progress is None:
        progress = LessonProgress(
            lesson_id=canonical,
            status="done",
            completed_at=now,
            updated_at=now,
        )
    else:
        progress.status = "done"
        progress.completed_at = now
        progress.updated_at = now
    db.add(progress)
    db.commit()
    return {"lesson_id": canonical, "progress": progress_dict(progress)}


@router.delete("/lessons/{lesson_id}/complete")
def undo_complete_lesson(
    lesson_id: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    record = _resolve_lesson(request, lesson_id)
    canonical = record["id"]
    progress = db.get(LessonProgress, canonical)
    if progress is not None:
        progress.status = "not_started"
        progress.completed_at = None
        progress.updated_at = utcnow()
        db.add(progress)
        db.commit()
    return {"lesson_id": canonical, "progress": progress_dict(progress)}
