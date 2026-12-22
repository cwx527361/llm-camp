"""JSON serialisers shared by API route modules."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from app.db.models import FsrsCard, Question, Unit, UnitProgress


def iso(value: datetime | None) -> str | None:
    return value.isoformat() if value is not None else None


def progress_dict(progress: UnitProgress | None) -> dict[str, Any]:
    if progress is None:
        return {
            "status": "not_started",
            "completed_at": None,
            "confidence": None,
            "note_md": "",
        }
    return {
        "status": progress.status,
        "completed_at": iso(progress.completed_at),
        "confidence": progress.confidence,
        "note_md": progress.note_md,
    }


def unit_summary(unit: Unit, progress: UnitProgress | None) -> dict[str, Any]:
    return {
        "id": unit.id,
        "slug": unit.slug,
        "track": unit.track,
        "stage": unit.stage,
        "order": unit.order,
        "title": unit.title,
        "summary": unit.summary,
        "est_minutes": unit.est_minutes,
        "difficulty": unit.difficulty,
        "exam_relevance": unit.exam_relevance,
        "tags": unit.tags,
        "prerequisites": unit.prerequisites,
        "objectives": unit.objectives,
        "progress": progress_dict(progress),
    }


def question_dict(q: Question) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": q.id,
        "unit_id": q.unit_id,
        "type": q.type,
        "stem_md": q.stem_md,
        "options": q.options,
        "answer": q.answer,
        "explanation_md": q.explanation_md,
        "difficulty": q.difficulty,
        "bloom": q.bloom,
        "tags": q.tags,
        "source": q.source,
        "status": q.status,
        "version": q.version,
    }
    data.update(q.payload or {})
    return data


def card_dict(card: FsrsCard) -> dict[str, Any]:
    return {
        "question_id": card.question_id,
        "due_at": iso(card.due_at),
        "stability": card.stability,
        "difficulty": card.difficulty,
        "reps": card.reps,
        "lapses": card.lapses,
        "state": card.state,
        "last_review_at": iso(card.last_review_at),
    }
