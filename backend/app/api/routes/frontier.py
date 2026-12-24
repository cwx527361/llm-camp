from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services import frontier as service

router = APIRouter(tags=["frontier"])


class FrontierProgressRequest(BaseModel):
    read: bool | None = None
    saved: bool | None = None


def _content_dir(request: Request) -> Any:
    return request.app.state.settings.content_dir


@router.get("/frontier")
def get_frontier(
    request: Request,
    category: str | None = Query(default=None),
    status: str = Query(default="verified"),
    min_relevance: int | None = Query(default=None, ge=1, le=5),
    tag: str | None = Query(default=None),
    q: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return service.list_entries(
            db,
            _content_dir(request),
            category=category,
            status=status,
            min_relevance=min_relevance,
            tag=tag,
            query=q,
        )
    except service.FrontierError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.get("/frontier/{entry_id}")
def get_frontier_entry(
    entry_id: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        return service.get_entry(db, _content_dir(request), entry_id)
    except service.FrontierError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.post("/frontier/{entry_id}/read")
def post_frontier_progress(
    entry_id: str,
    body: FrontierProgressRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return service.update_progress(
            db, _content_dir(request), entry_id, read=body.read, saved=body.saved
        )
    except service.FrontierError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
