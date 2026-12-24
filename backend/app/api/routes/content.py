from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.serializers import progress_dict, question_dict, unit_summary
from app.db.models import Question, Unit, UnitProgress, utcnow
from app.db.session import get_db
from app.services.frontier import related_for_unit
from app.services.progress import get_or_create_daily_stat, local_date

router = APIRouter(tags=["content"])


class CompleteRequest(BaseModel):
    confidence: int | None = Field(default=None, ge=1, le=5)
    note_md: str | None = None


class NoteRequest(BaseModel):
    note_md: str


def _get_unit_or_404(db: Session, slug: str) -> Unit:
    unit = db.scalar(select(Unit).where(Unit.slug == slug))
    if unit is None:
        raise HTTPException(status_code=404, detail=f"unit not found: {slug}")
    return unit


@router.get("/roadmap")
def get_roadmap(db: Session = Depends(get_db)) -> dict[str, Any]:
    units = db.scalars(select(Unit).order_by(Unit.track, Unit.stage, Unit.order)).all()
    progress_rows = db.scalars(select(UnitProgress)).all()
    progress_map = {p.unit_id: p for p in progress_rows}
    done_ids = {p.unit_id for p in progress_rows if p.status == "done"}

    tracks: dict[str, list[dict[str, Any]]] = {}
    for unit in units:
        progress = progress_map.get(unit.id)
        if progress is not None and progress.status == "done":
            state = "done"
        elif all(pre in done_ids for pre in (unit.prerequisites or [])):
            state = "available"
        else:
            state = "locked"
        item = unit_summary(unit, progress)
        item["state"] = state
        tracks.setdefault(unit.track, []).append(item)

    completed = len(done_ids)
    track_rows = []
    for name, items in tracks.items():
        done_here = sum(1 for item in items if item["state"] == "done")
        track_rows.append(
            {
                "track": name,
                "units": items,
                "total": len(items),
                "completed": done_here,
                "percent": round(done_here / len(items) * 100) if items else 0,
            }
        )
    return {
        "tracks": track_rows,
        "total": len(units),
        "completed": completed,
    }


@router.get("/units/{slug}")
def get_unit(
    slug: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    unit = _get_unit_or_404(db, slug)
    progress = db.get(UnitProgress, unit.id)
    question_count = (
        db.scalar(
            select(func.count()).select_from(Question).where(Question.unit_id == unit.id)
        )
        or 0
    )
    done_ids = set(
        db.scalars(select(UnitProgress.unit_id).where(UnitProgress.status == "done")).all()
    )
    if progress is not None and progress.status == "done":
        state = "done"
    elif all(pre in done_ids for pre in (unit.prerequisites or [])):
        state = "available"
    else:
        state = "locked"
    data = unit_summary(unit, progress)
    data.update(
        {
            "state": state,
            "content_md": unit.content_md,
            "question_count": int(question_count),
            "source_urls": unit.source_urls,
            "license": unit.license,
            "related_frontier": related_for_unit(
                db, request.app.state.settings.content_dir, unit.id
            ),
        }
    )
    return data


@router.post("/units/{slug}/complete")
def complete_unit(
    slug: str, payload: CompleteRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    unit = _get_unit_or_404(db, slug)
    progress = db.get(UnitProgress, unit.id)
    was_done = progress is not None and progress.status == "done"
    if progress is None:
        progress = UnitProgress(unit_id=unit.id)
    progress.status = "done"
    progress.completed_at = utcnow()
    if payload.confidence is not None:
        progress.confidence = payload.confidence
    if payload.note_md is not None:
        progress.note_md = payload.note_md
    progress.updated_at = utcnow()
    db.add(progress)
    if not was_done:
        stat = get_or_create_daily_stat(db)
        stat.units_completed += 1
    db.commit()
    return {"unit_id": unit.id, "slug": unit.slug, "progress": progress_dict(progress)}


@router.delete("/units/{slug}/complete")
def undo_complete_unit(slug: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    unit = _get_unit_or_404(db, slug)
    progress = db.get(UnitProgress, unit.id)
    if progress is not None and progress.status == "done":
        if progress.completed_at is not None and local_date(progress.completed_at) == local_date():
            stat = get_or_create_daily_stat(db)
            stat.units_completed = max(0, stat.units_completed - 1)
        progress.status = "not_started"
        progress.completed_at = None
        progress.updated_at = utcnow()
        db.add(progress)
        db.commit()
    return {"unit_id": unit.id, "slug": unit.slug, "progress": progress_dict(progress)}


@router.put("/units/{slug}/note")
def update_note(
    slug: str, payload: NoteRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    unit = _get_unit_or_404(db, slug)
    progress = db.get(UnitProgress, unit.id)
    if progress is None:
        progress = UnitProgress(unit_id=unit.id, status="in_progress")
    progress.note_md = payload.note_md
    progress.updated_at = utcnow()
    db.add(progress)
    db.commit()
    return {"unit_id": unit.id, "slug": unit.slug, "progress": progress_dict(progress)}


@router.get("/questions")
def list_questions(
    unit_id: Annotated[str | None, Query()] = None,
    qtype: Annotated[str | None, Query(alias="type")] = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = select(Question).order_by(Question.unit_id, Question.id)
    if unit_id:
        stmt = stmt.where(Question.unit_id == unit_id)
    if qtype:
        stmt = stmt.where(Question.type == qtype)
    rows = db.scalars(stmt).all()
    return {"items": [question_dict(q) for q in rows], "total": len(rows)}
