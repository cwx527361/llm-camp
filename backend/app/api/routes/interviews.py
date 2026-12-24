from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services import interviews as service

router = APIRouter(tags=["interviews"])


class InterviewCreateRequest(BaseModel):
    mode: str = Field(default="rapid", min_length=1, max_length=24)
    count: int | None = Field(default=None, ge=1, le=20)
    difficulty: int | None = Field(default=None, ge=1, le=5)


class InterviewAnswerRequest(BaseModel):
    response: str | list[str] | None = None
    self_rating: int | None = Field(default=None, ge=1, le=5)
    timed_out: bool = False
    time_spent_ms: int = Field(default=0, ge=0)


def _content_dir(request: Request) -> Any:
    return request.app.state.settings.content_dir


def _raise(exc: service.InterviewError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail=str(exc))


@router.get("/interviews/meta")
def get_interview_meta(request: Request) -> dict[str, Any]:
    try:
        return service.interview_meta(_content_dir(request))
    except service.InterviewError as exc:
        raise _raise(exc) from exc


@router.get("/interviews")
def get_interviews(
    request: Request,
    mode: str | None = Query(default=None),
    status: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return service.list_interviews(db, _content_dir(request), mode=mode, status=status)
    except service.InterviewError as exc:
        raise _raise(exc) from exc


@router.post("/interviews", status_code=201)
def post_interview(
    body: InterviewCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return service.create_interview(
            db, _content_dir(request), body.mode, body.count, body.difficulty
        )
    except service.InterviewError as exc:
        raise _raise(exc) from exc


@router.get("/interviews/{session_id}")
def get_interview(
    session_id: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        return service.get_interview_state(db, _content_dir(request), session_id)
    except service.InterviewError as exc:
        raise _raise(exc) from exc


@router.post("/interviews/{session_id}/answers")
def post_interview_answer(
    session_id: str,
    body: InterviewAnswerRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return service.submit_answer(
            db,
            _content_dir(request),
            session_id,
            response=body.response,
            self_rating=body.self_rating,
            timed_out=body.timed_out,
            time_spent_ms=body.time_spent_ms,
        )
    except service.InterviewError as exc:
        raise _raise(exc) from exc


@router.post("/interviews/{session_id}/next")
def post_interview_next(
    session_id: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        return service.next_item(db, _content_dir(request), session_id)
    except service.InterviewError as exc:
        raise _raise(exc) from exc


@router.post("/interviews/{session_id}/finish")
def post_interview_finish(
    session_id: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        return service.finish_interview(db, _content_dir(request), session_id)
    except service.InterviewError as exc:
        raise _raise(exc) from exc


@router.post("/interviews/{session_id}/abandon")
def post_interview_abandon(
    session_id: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        return service.abandon_interview(db, _content_dir(request), session_id)
    except service.InterviewError as exc:
        raise _raise(exc) from exc


@router.get("/interviews/{session_id}/report")
def get_interview_report(
    session_id: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        return service.get_report(db, _content_dir(request), session_id)
    except service.InterviewError as exc:
        raise _raise(exc) from exc


@router.get("/interviews/{session_id}/report.md")
def get_interview_report_md(
    session_id: str, request: Request, db: Session = Depends(get_db)
) -> PlainTextResponse:
    try:
        report = service.get_report(db, _content_dir(request), session_id)
    except service.InterviewError as exc:
        raise _raise(exc) from exc
    markdown = service.report_markdown(report)
    return PlainTextResponse(
        markdown,
        media_type="text/markdown; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="interview-{session_id}.md"'
        },
    )
