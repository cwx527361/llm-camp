from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.spaces import (
    SpaceNotFoundError,
    get_space,
    list_spaces,
)

router = APIRouter(tags=["spaces"])


@router.get("/spaces")
def get_spaces(request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        return list_spaces(db, request.app.state.settings.content_dir)
    except (ValueError, OSError, KeyError) as exc:
        raise HTTPException(status_code=500, detail=f"spaces unavailable: {exc}") from exc


@router.get("/spaces/{space_id}")
def get_space_detail(
    space_id: str, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        return get_space(db, request.app.state.settings.content_dir, space_id)
    except SpaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except (ValueError, OSError, KeyError) as exc:
        raise HTTPException(status_code=500, detail=f"space unavailable: {exc}") from exc
