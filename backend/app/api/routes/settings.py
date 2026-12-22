from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Setting, utcnow
from app.db.session import get_db

router = APIRouter(tags=["settings"])

EDITABLE_KEYS = ("llm_base_url", "llm_model", "theme", "locale")


class SettingsOut(BaseModel):
    llm_base_url: str
    llm_model: str
    theme: str
    locale: str


class SettingsUpdate(BaseModel):
    llm_base_url: str | None = Field(default=None, max_length=512)
    llm_model: str | None = Field(default=None, max_length=256)
    theme: str | None = Field(default=None, max_length=32)
    locale: str | None = Field(default=None, max_length=32)


def _current_values(request: Request, db: Session) -> dict[str, str]:
    app_settings = request.app.state.settings
    values = {
        "llm_base_url": app_settings.llm_base_url,
        "llm_model": app_settings.llm_model,
        "theme": app_settings.theme,
        "locale": app_settings.locale,
    }
    for row in db.scalars(select(Setting)).all():
        if row.key in values:
            values[row.key] = row.value
    return values


@router.get("/settings", response_model=SettingsOut)
def get_settings_api(request: Request, db: Session = Depends(get_db)) -> SettingsOut:
    return SettingsOut(**_current_values(request, db))


@router.put("/settings", response_model=SettingsOut)
def update_settings_api(
    payload: SettingsUpdate, request: Request, db: Session = Depends(get_db)
) -> SettingsOut:
    updates = payload.model_dump(exclude_unset=True, exclude_none=True)
    for key, value in updates.items():
        if key not in EDITABLE_KEYS:
            continue
        row = db.get(Setting, key)
        if row is None:
            row = Setting(key=key, value=str(value), updated_at=utcnow())
            db.add(row)
        else:
            row.value = str(value)
            row.updated_at = utcnow()
    db.commit()
    return SettingsOut(**_current_values(request, db))
