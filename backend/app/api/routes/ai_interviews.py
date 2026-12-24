from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services import ai_interview, resumes

router = APIRouter(tags=["ai-interviews"])


class AiPlanRequest(BaseModel):
    resume_id: str = Field(min_length=1)
    company: str = Field(default="", max_length=160)
    role: str = Field(min_length=1, max_length=120)
    jd: str = Field(default="", max_length=12_000)
    question_count: int = Field(default=6, ge=3, le=10)
    search_web: bool = True


class AiInterviewStartRequest(BaseModel):
    plan_id: str = Field(min_length=1)


class AiInterviewAnswerRequest(BaseModel):
    answer: str = Field(min_length=1, max_length=12_000)


def _error(exc: resumes.ResumeError | ai_interview.AiInterviewError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail=str(exc))


@router.post("/ai-interviews/plan")
async def post_ai_plan(
    body: AiPlanRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        resume = resumes.get_resume_model(db, body.resume_id)
        return await ai_interview.generate_plan(
            db,
            request.app.state.settings,
            resume,
            company=body.company,
            role=body.role,
            jd=body.jd,
            question_count=body.question_count,
            use_web_search=body.search_web,
        )
    except (resumes.ResumeError, ai_interview.AiInterviewError) as exc:
        raise _error(exc) from exc


@router.post("/ai-interviews", status_code=201)
def post_ai_interview(
    body: AiInterviewStartRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        return ai_interview.start_ai_interview(db, body.plan_id)
    except ai_interview.AiInterviewError as exc:
        raise _error(exc) from exc


@router.get("/ai-interviews/{run_id}")
def get_ai_interview(run_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        return ai_interview.get_ai_interview_state(db, run_id)
    except ai_interview.AiInterviewError as exc:
        raise _error(exc) from exc


@router.post("/ai-interviews/{run_id}/answers")
async def post_ai_interview_answer(
    run_id: str,
    body: AiInterviewAnswerRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return await ai_interview.submit_answer(
            db, request.app.state.settings, run_id, body.answer
        )
    except ai_interview.AiInterviewError as exc:
        raise _error(exc) from exc


@router.post("/ai-interviews/{run_id}/abandon")
def post_ai_interview_abandon(
    run_id: str, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        return ai_interview.abandon_ai_interview(db, run_id)
    except ai_interview.AiInterviewError as exc:
        raise _error(exc) from exc


@router.get("/ai-interviews/{run_id}/report")
def get_ai_interview_report(
    run_id: str, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        return ai_interview.get_ai_report(db, run_id)
    except ai_interview.AiInterviewError as exc:
        raise _error(exc) from exc


@router.get("/ai-interviews/{run_id}/report.md")
def get_ai_interview_report_md(
    run_id: str, db: Session = Depends(get_db)
) -> PlainTextResponse:
    try:
        report = ai_interview.get_ai_report(db, run_id)
    except ai_interview.AiInterviewError as exc:
        raise _error(exc) from exc
    return PlainTextResponse(
        ai_interview.ai_report_markdown(report),
        media_type="text/markdown; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="ai-interview-{run_id}.md"'
        },
    )
