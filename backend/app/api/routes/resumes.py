from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.serializers import iso
from app.db.session import get_db
from app.services import ai_interview, resumes

router = APIRouter(tags=["resumes"])


class ResumeUploadRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=240)
    content_base64: str = Field(min_length=1)


class ResumeTextRequest(BaseModel):
    title: str = Field(default="粘贴的简历", max_length=120)
    text: str = Field(min_length=20, max_length=80_000)


class ResumeDiagnoseRequest(BaseModel):
    company: str = Field(default="", max_length=160)
    role: str = Field(default="", max_length=160)
    jd: str = Field(default="", max_length=12_000)


def _error(exc: resumes.ResumeError | ai_interview.AiInterviewError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail=str(exc))


@router.post("/resumes", status_code=201)
def post_resume_upload(
    body: ResumeUploadRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        resume = resumes.create_resume_from_upload(db, body.filename, body.content_base64)
    except resumes.ResumeError as exc:
        raise _error(exc) from exc
    return resumes.resume_detail(resume)


@router.post("/resumes/text", status_code=201)
def post_resume_text(
    body: ResumeTextRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        resume = resumes.create_resume_from_text(db, body.text, body.title)
    except resumes.ResumeError as exc:
        raise _error(exc) from exc
    return resumes.resume_detail(resume)


@router.get("/resumes")
def get_resumes(db: Session = Depends(get_db)) -> dict[str, Any]:
    return resumes.list_resumes(db)


@router.get("/resumes/{resume_id}")
def get_resume(resume_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        resume = resumes.get_resume_model(db, resume_id)
    except resumes.ResumeError as exc:
        raise _error(exc) from exc
    return resumes.resume_detail(resume)


@router.delete("/resumes/{resume_id}")
def remove_resume(resume_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        resumes.delete_resume(db, resume_id)
    except resumes.ResumeError as exc:
        raise _error(exc) from exc
    return {"deleted": True, "id": resume_id}


@router.post("/resumes/{resume_id}/diagnose")
async def diagnose_resume(
    resume_id: str,
    body: ResumeDiagnoseRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        resume = resumes.get_resume_model(db, resume_id)
        result = await ai_interview.diagnose_resume(
            db,
            request.app.state.settings,
            resume,
            company=body.company,
            role=body.role,
            jd=body.jd,
        )
    except (resumes.ResumeError, ai_interview.AiInterviewError) as exc:
        raise _error(exc) from exc
    return {
        "resume": resumes.resume_detail(result["resume"]),
        "model": result["model"],
        "diagnosed_at": iso(result["diagnosed_at"]),
    }
