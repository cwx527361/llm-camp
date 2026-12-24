from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services import frontier as service

router = APIRouter(tags=["frontier"])

SourceName = Literal["arxiv", "hackernews"]


def _default_sources() -> list[SourceName]:
    return ["arxiv"]


class FrontierProgressRequest(BaseModel):
    read: bool | None = None
    saved: bool | None = None


class SubscriptionCreateRequest(BaseModel):
    keyword: str = Field(min_length=1, max_length=80)
    sources: list[SourceName] = Field(default_factory=_default_sources)
    interval_minutes: int = Field(default=360, ge=15, le=43200)
    max_results: int = Field(default=6, ge=1, le=20)
    enabled: bool = True


class SubscriptionUpdateRequest(BaseModel):
    keyword: str | None = Field(default=None, min_length=1, max_length=80)
    sources: list[SourceName] | None = None
    interval_minutes: int | None = Field(default=None, ge=15, le=43200)
    max_results: int | None = Field(default=None, ge=1, le=20)
    enabled: bool | None = None


def _content_dir(request: Request) -> Any:
    return request.app.state.settings.content_dir


@router.get("/frontier")
def get_frontier(
    request: Request,
    category: str | None = Query(default=None),
    status: str = Query(default="active"),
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


@router.get("/frontier/subscriptions")
def get_subscriptions(
    request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    result = service.list_subscriptions(db)
    result["scheduler_enabled"] = bool(
        request.app.state.settings.frontier_scheduler_enabled
    )
    result["scheduler_interval_seconds"] = int(
        request.app.state.settings.frontier_scheduler_interval_seconds
    )
    return result


@router.post("/frontier/subscriptions", status_code=201)
def post_subscription(
    body: SubscriptionCreateRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        return service.create_subscription(
            db,
            keyword=body.keyword,
            sources=list(body.sources),
            interval_minutes=body.interval_minutes,
            max_results=body.max_results,
            enabled=body.enabled,
        )
    except service.FrontierError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.patch("/frontier/subscriptions/{subscription_id}")
def patch_subscription(
    subscription_id: str,
    body: SubscriptionUpdateRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return service.update_subscription(
            db, subscription_id, body.model_dump(exclude_unset=True)
        )
    except service.FrontierError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.delete("/frontier/subscriptions/{subscription_id}")
def remove_subscription(
    subscription_id: str, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        service.delete_subscription(db, subscription_id)
    except service.FrontierError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    return {"deleted": True, "id": subscription_id}


@router.post("/frontier/subscriptions/{subscription_id}/refresh")
async def refresh_subscription_now(
    subscription_id: str,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return await service.refresh_subscription_by_id(
            db,
            subscription_id,
            timeout=float(request.app.state.settings.frontier_http_timeout_seconds),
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
