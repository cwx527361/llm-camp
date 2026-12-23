from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.curriculum import build_curriculum

router = APIRouter(tags=["curriculum"])


@router.get("/curriculum")
def get_curriculum(request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        return build_curriculum(db, request.app.state.settings.content_dir)
    except (ValueError, OSError, KeyError) as exc:
        raise HTTPException(status_code=500, detail=f"curriculum unavailable: {exc}") from exc
