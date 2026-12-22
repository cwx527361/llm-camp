from __future__ import annotations

from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.serializers import iso
from app.db.models import ExperimentRun, LabRun, utcnow
from app.db.session import get_db
from app.services import labs as lab_service

router = APIRouter(tags=["labs"])


class RunCodeRequest(BaseModel):
    code: str = Field(min_length=1, max_length=20_000)


def _run_dict(run: LabRun) -> dict[str, Any]:
    return {
        "id": run.id,
        "lab_id": run.lab_id,
        "kind": run.kind,
        "passed": run.passed,
        "status": run.status,
        "duration_ms": run.duration_ms,
        "code_md5": run.code_md5,
        "created_at": iso(run.created_at),
    }


def _experiment_run_dict(run: ExperimentRun) -> dict[str, Any]:
    return {
        "id": run.id,
        "exp_id": run.exp_id,
        "exit_code": run.exit_code,
        "status": run.status,
        "duration_ms": run.duration_ms,
        "created_at": iso(run.created_at),
    }


def _labs_dir(request: Request) -> Path:
    return request.app.state.settings.labs_dir


def _find_lab_or_404(labs_dir: Path, lab_id: str) -> dict[str, Any]:
    try:
        return lab_service.find_lab(labs_dir, lab_id)
    except lab_service.LabNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


def _find_exp_or_404(labs_dir: Path, exp_id: str) -> dict[str, Any]:
    try:
        return lab_service.find_experiment(labs_dir, exp_id)
    except lab_service.LabNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/labs")
def list_labs(request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    labs_dir = _labs_dir(request)
    labs = lab_service.load_lab_registry(labs_dir)
    runs = db.scalars(
        select(LabRun).order_by(LabRun.created_at.desc(), LabRun.id.desc())
    ).all()
    latest: dict[str, LabRun] = {}
    ever_passed: set[str] = set()
    for run in runs:
        latest.setdefault(run.lab_id, run)
        if run.passed:
            ever_passed.add(run.lab_id)

    items = []
    for lab in labs:
        lab_id = str(lab["id"])
        item = dict(lab)
        item["passed"] = lab_id in ever_passed
        item["last_run"] = _run_dict(latest[lab_id]) if lab_id in latest else None
        items.append(item)
    return {"items": items, "total": len(items)}


@router.get("/labs/{lab_id}")
def get_lab(
    lab_id: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    labs_dir = _labs_dir(request)
    lab = _find_lab_or_404(labs_dir, lab_id)
    detail = dict(lab)
    runs = db.scalars(
        select(LabRun)
        .where(LabRun.lab_id == lab_id)
        .order_by(LabRun.created_at.desc(), LabRun.id.desc())
    ).all()
    detail["passed"] = any(run.passed for run in runs)
    detail["last_run"] = _run_dict(runs[0]) if runs else None
    detail["recent_runs"] = [_run_dict(run) for run in runs[:5]]

    if lab.get("type") == "code":
        meta = lab_service.load_code_meta(labs_dir, lab_id)
        detail["starter"] = lab_service.load_code_starter(labs_dir, lab_id)
        detail["signature"] = meta.get("signature", "")
        detail["timeout_seconds"] = meta.get("timeout_seconds", 10)
        detail["hint_count"] = len(lab_service.load_hints(labs_dir, lab_id))
    return detail


@router.get("/labs/{lab_id}/hint")
def get_lab_hint(
    lab_id: str,
    request: Request,
    level: Annotated[int, Query(ge=1, le=3)] = 1,
) -> dict[str, Any]:
    labs_dir = _labs_dir(request)
    lab = _find_lab_or_404(labs_dir, lab_id)
    if lab.get("type") != "code":
        raise HTTPException(status_code=400, detail="only code labs provide hints")
    hints = lab_service.load_hints(labs_dir, lab_id)
    if level > len(hints):
        raise HTTPException(status_code=404, detail="no hint at this level yet")
    return {
        "lab_id": lab_id,
        "level": level,
        "max_level": len(hints),
        "hint": hints[level - 1],
    }


@router.post("/labs/{lab_id}/run")
def run_lab(
    lab_id: str, payload: RunCodeRequest, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    labs_dir = _labs_dir(request)
    lab = _find_lab_or_404(labs_dir, lab_id)
    if lab.get("type") != "code":
        raise HTTPException(status_code=400, detail="only code labs can be executed")
    try:
        result = lab_service.run_code_lab(labs_dir, lab_id, payload.code)
    except lab_service.LabNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except lab_service.LabValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    run = LabRun(
        lab_id=lab_id,
        kind="code",
        passed=bool(result["passed"]),
        status=str(result["status"]),
        duration_ms=int(result["duration_ms"]),
        code_md5=str(result["code_md5"]),
        created_at=utcnow(),
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return {
        **result,
        "lab_id": lab_id,
        "run_id": run.id,
        "created_at": iso(run.created_at),
    }


@router.post("/labs/{lab_id}/complete")
def complete_visual_lab(
    lab_id: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    labs_dir = _labs_dir(request)
    lab = _find_lab_or_404(labs_dir, lab_id)
    if lab.get("type") != "visual":
        raise HTTPException(
            status_code=400,
            detail="code labs are marked passed by the code runner",
        )
    existing = db.scalars(
        select(LabRun)
        .where(LabRun.lab_id == lab_id, LabRun.passed.is_(True))
        .order_by(LabRun.id.desc())
    ).first()
    if existing is not None:
        return {"lab_id": lab_id, "passed": True, "run": _run_dict(existing)}
    run = LabRun(
        lab_id=lab_id,
        kind="visual",
        passed=True,
        status="passed",
        duration_ms=0,
        code_md5="",
        created_at=utcnow(),
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return {"lab_id": lab_id, "passed": True, "run": _run_dict(run)}


@router.get("/experiments")
def list_experiments(
    request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    labs_dir = _labs_dir(request)
    experiments = lab_service.load_experiment_registry(labs_dir)
    runs = db.scalars(
        select(ExperimentRun).order_by(ExperimentRun.created_at.desc(), ExperimentRun.id.desc())
    ).all()
    latest: dict[str, ExperimentRun] = {}
    for run in runs:
        latest.setdefault(run.exp_id, run)

    items = []
    for exp in experiments:
        exp_id = str(exp["id"])
        last = latest.get(exp_id)
        items.append(
            {
                "id": exp_id,
                "title": exp.get("title", exp_id),
                "description": exp.get("description", ""),
                "source": exp.get("source", ""),
                "tags": exp.get("tags", []),
                "timeout": exp.get("timeout", 10),
                "passed": bool(last and last.status == "passed"),
                "last_run": _experiment_run_dict(last) if last else None,
            }
        )
    return {"items": items, "total": len(items)}


@router.post("/experiments/{exp_id}/run")
def run_experiment(
    exp_id: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    labs_dir = _labs_dir(request)
    _find_exp_or_404(labs_dir, exp_id)
    try:
        result = lab_service.run_experiment(labs_dir, exp_id)
    except lab_service.LabNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except lab_service.LabValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    run = ExperimentRun(
        exp_id=exp_id,
        exit_code=int(result["exit_code"]),
        status=str(result["status"]),
        duration_ms=int(result["duration_ms"]),
        created_at=utcnow(),
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return {
        **result,
        "exp_id": exp_id,
        "run_id": run.id,
        "created_at": iso(run.created_at),
    }
