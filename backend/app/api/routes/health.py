from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Request
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db

router = APIRouter(tags=["system"])


@router.get("/health")
def health(request: Request, db: Session = Depends(get_db)) -> dict[str, str]:
    try:
        db.execute(text("SELECT 1"))
        db_status = "ok"
    except Exception:
        db_status = "error"

    settings = request.app.state.settings
    return {
        "status": "ok" if db_status == "ok" else "degraded",
        "version": settings.version,
        "db": db_status,
        "time": datetime.now(UTC).isoformat(),
    }
