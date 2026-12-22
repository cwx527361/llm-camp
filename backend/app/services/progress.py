"""Shared helpers for local-date study statistics."""

from __future__ import annotations

from datetime import UTC, date, datetime

from sqlalchemy.orm import Session

from app.db.models import DailyStat
from app.services.fsrs import as_utc


def local_date(value: datetime | None = None) -> date:
    current = as_utc(value) or datetime.now(UTC)
    return current.astimezone().date()


def get_or_create_daily_stat(db: Session, day: date | None = None) -> DailyStat:
    key = (day or local_date()).isoformat()
    stat = db.get(DailyStat, key)
    if stat is None:
        stat = DailyStat(
            date=key,
            reviews=0,
            correct=0,
            study_minutes=0,
            units_completed=0,
        )
        db.add(stat)
    return stat


def record_study_activity(
    db: Session,
    *,
    correct: bool,
    duration_ms: int = 0,
    units_completed_delta: int = 0,
    day: date | None = None,
) -> DailyStat:
    stat = get_or_create_daily_stat(db, day)
    stat.reviews += 1
    if correct:
        stat.correct += 1
    stat.study_minutes += max(0, duration_ms) // 60_000
    stat.units_completed = max(0, stat.units_completed + units_completed_delta)
    return stat
