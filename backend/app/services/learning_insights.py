"""Period, stage, track and question-type breakdowns for the dashboard."""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Sequence
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import yaml

from app.db.models import (
    LessonProgress,
    Question,
    QuestionAttempt,
    ReviewLog,
    Unit,
    UnitProgress,
)
from app.services.lessons import load_lessons
from app.services.progress import local_date

PERIOD_LABELS = {
    "today": "今日",
    "week": "本周",
    "month": "本月",
    "all": "全部",
}

QUESTION_TYPE_LABELS = {
    "single": "单选题",
    "multi": "多选题",
    "cloze": "填空题",
    "oral": "口述题",
    "judge": "判断题",
    "code": "代码题",
}

QUESTION_TYPE_ORDER = ["single", "multi", "cloze", "oral", "judge", "code"]


def _accuracy(correct: int, total: int) -> float:
    return round(correct / total * 100, 1) if total else 0.0


def _read_yaml(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except (OSError, yaml.YAMLError):
        return {}
    return data if isinstance(data, dict) else {}


def _period_bounds(today: date, key: str) -> tuple[date | None, date]:
    if key == "today":
        return today, today
    if key == "week":
        return today - timedelta(days=today.weekday()), today
    if key == "month":
        return today.replace(day=1), today
    return None, today


def _range_label(start: date | None, end: date, key: str) -> str:
    if key == "all" or start is None:
        return "全部时间"
    if key == "month":
        return f"{start.year}-{start.month:02d}"
    if start == end:
        return f"{start.month:02d}-{start.day:02d}"
    return f"{start.month:02d}-{start.day:02d} ~ {end.month:02d}-{end.day:02d}"


def _within(day: date, start: date | None, end: date) -> bool:
    return day <= end and (start is None or day >= start)


def _period_stats(
    attempts: Sequence[QuestionAttempt],
    review_logs: Sequence[ReviewLog],
    today: date,
    key: str,
) -> dict[str, Any]:
    start, end = _period_bounds(today, key)
    selected_attempts = [
        attempt for attempt in attempts if _within(local_date(attempt.created_at), start, end)
    ]
    selected_reviews = [
        log for log in review_logs if _within(local_date(log.created_at), start, end)
    ]
    correct = sum(1 for attempt in selected_attempts if attempt.correct)
    active_days = {
        local_date(attempt.created_at) for attempt in selected_attempts
    } | {local_date(log.created_at) for log in selected_reviews}
    total_ms = sum(
        max(0, int(attempt.duration_ms or 0)) for attempt in selected_attempts
    ) + sum(max(0, int(log.duration_ms or 0)) for log in selected_reviews)
    return {
        "key": key,
        "label": PERIOD_LABELS[key],
        "start_date": start.isoformat() if start else None,
        "end_date": end.isoformat(),
        "range_label": _range_label(start, end, key),
        "attempts": len(selected_attempts),
        "correct": correct,
        "accuracy": _accuracy(correct, len(selected_attempts)),
        "review_logs": len(selected_reviews),
        "total_activities": len(selected_attempts) + len(selected_reviews),
        "study_minutes": total_ms // 60_000,
        "active_days": len(active_days),
        "units_completed": 0,
        "lessons_completed": 0,
    }


def _completion_counts(
    unit_progress: Sequence[UnitProgress],
    lesson_progress: Sequence[LessonProgress],
    today: date,
) -> dict[str, dict[str, int]]:
    """Completed units/lessons inside each period, attributed to completion date."""
    result: dict[str, dict[str, int]] = {}
    for key in PERIOD_LABELS:
        start, end = _period_bounds(today, key)
        units_completed = 0
        for unit_row in unit_progress:
            if unit_row.status != "done":
                continue
            done_day = local_date(unit_row.completed_at) if unit_row.completed_at else None
            if done_day is None:
                if key == "all":
                    units_completed += 1
            elif _within(done_day, start, end):
                units_completed += 1
        lessons_completed = 0
        for lesson_row in lesson_progress:
            if lesson_row.status != "done":
                continue
            stamp = lesson_row.completed_at or lesson_row.updated_at
            done_day = local_date(stamp) if stamp else None
            if done_day is None:
                if key == "all":
                    lessons_completed += 1
            elif _within(done_day, start, end):
                lessons_completed += 1
        result[key] = {
            "units_completed": units_completed,
            "lessons_completed": lessons_completed,
        }
    return result


def _daily_trend(
    attempts: Sequence[QuestionAttempt],
    review_logs: Sequence[ReviewLog],
    today: date,
    days: int = 14,
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for offset in range(days - 1, -1, -1):
        day = today - timedelta(days=offset)
        day_attempts = [a for a in attempts if local_date(a.created_at) == day]
        day_reviews = [r for r in review_logs if local_date(r.created_at) == day]
        correct = sum(1 for a in day_attempts if a.correct)
        total_ms = sum(max(0, int(a.duration_ms or 0)) for a in day_attempts) + sum(
            max(0, int(r.duration_ms or 0)) for r in day_reviews
        )
        rows.append(
            {
                "date": day.isoformat(),
                "label": "今天" if offset == 0 else f"{day.month}/{day.day}",
                "weekday": ["周一", "周二", "周三", "周四", "周五", "周六", "周日"][day.weekday()],
                "attempts": len(day_attempts),
                "correct": correct,
                "accuracy": _accuracy(correct, len(day_attempts)),
                "review_logs": len(day_reviews),
                "total_activities": len(day_attempts) + len(day_reviews),
                "study_minutes": total_ms // 60_000,
            }
        )
    return rows


def _weekly_trend(
    attempts: Sequence[QuestionAttempt],
    review_logs: Sequence[ReviewLog],
    today: date,
    weeks: int = 8,
) -> list[dict[str, Any]]:
    current_monday = today - timedelta(days=today.weekday())
    rows: list[dict[str, Any]] = []
    for index in range(weeks - 1, -1, -1):
        start = current_monday - timedelta(weeks=index)
        end = min(start + timedelta(days=6), today)
        week_attempts = [
            a for a in attempts if _within(local_date(a.created_at), start, end)
        ]
        week_reviews = [
            r for r in review_logs if _within(local_date(r.created_at), start, end)
        ]
        correct = sum(1 for a in week_attempts if a.correct)
        total_ms = sum(max(0, int(a.duration_ms or 0)) for a in week_attempts) + sum(
            max(0, int(r.duration_ms or 0)) for r in week_reviews
        )
        active_days = {
            local_date(a.created_at) for a in week_attempts
        } | {local_date(r.created_at) for r in week_reviews}
        rows.append(
            {
                "week_start": start.isoformat(),
                "week_end": end.isoformat(),
                "label": f"{start.month}/{start.day} 周",
                "is_current": index == 0,
                "attempts": len(week_attempts),
                "correct": correct,
                "accuracy": _accuracy(correct, len(week_attempts)),
                "review_logs": len(week_reviews),
                "total_activities": len(week_attempts) + len(week_reviews),
                "study_minutes": total_ms // 60_000,
                "active_days": len(active_days),
            }
        )
    return rows


def _stage_breakdown(
    attempts: Sequence[QuestionAttempt],
    questions: dict[str, Question],
    units: Sequence[Unit],
    unit_progress: Sequence[UnitProgress],
    lesson_progress: Sequence[LessonProgress],
    content_dir: Path,
) -> list[dict[str, Any]]:
    curriculum = _read_yaml(content_dir / "curriculum.yaml")
    try:
        lessons = load_lessons(content_dir)
    except (OSError, ValueError, yaml.YAMLError):
        lessons = {}
    unit_by_id = {unit.id: unit for unit in units}
    done_unit_ids = {p.unit_id for p in unit_progress if p.status == "done"}
    done_lesson_ids = {p.lesson_id for p in lesson_progress if p.status == "done"}

    stage_rows: list[dict[str, Any]] = []
    unit_to_stage: dict[str, str] = {}
    for raw_stage in sorted(
        curriculum.get("stages") or [], key=lambda item: int(item.get("order", 99))
    ):
        if not isinstance(raw_stage, dict):
            continue
        stage_id = str(raw_stage.get("id") or "")
        if not stage_id:
            continue
        stage_unit_ids: list[str] = []
        stage_lesson_ids: list[str] = []
        for module in raw_stage.get("modules") or []:
            if not isinstance(module, dict):
                continue
            for uid in module.get("unit_ids") or []:
                uid_text = str(uid)
                if uid_text in unit_by_id and uid_text not in stage_unit_ids:
                    stage_unit_ids.append(uid_text)
                    unit_to_stage[uid_text] = stage_id
            module_id = str(module.get("id") or "")
            if module_id in lessons and module_id not in stage_lesson_ids:
                stage_lesson_ids.append(module_id)
        raw_title = raw_stage.get("title") or stage_id
        stage_rows.append(
            {
                "id": stage_id,
                "order": int(raw_stage.get("order", 99)),
                "title": str(raw_title),
                "short_title": str(raw_stage.get("short_title") or raw_title),
                "unit_ids": stage_unit_ids,
                "lesson_ids": stage_lesson_ids,
                "unit_total": len(stage_unit_ids),
                "unit_completed": sum(1 for uid in stage_unit_ids if uid in done_unit_ids),
                "lesson_total": len(stage_lesson_ids),
                "lesson_completed": sum(1 for lid in stage_lesson_ids if lid in done_lesson_ids),
            }
        )

    # Any unit not referenced by the curriculum still gets an explicit stage row.
    unmapped = [unit for unit in units if unit.id not in unit_to_stage]
    if unmapped:
        stage_rows.append(
            {
                "id": "other",
                "order": 99,
                "title": "其他单元",
                "short_title": "其他",
                "unit_ids": [unit.id for unit in unmapped],
                "lesson_ids": [],
                "unit_total": len(unmapped),
                "unit_completed": sum(1 for unit in unmapped if unit.id in done_unit_ids),
                "lesson_total": 0,
                "lesson_completed": 0,
            }
        )
        for unit in unmapped:
            unit_to_stage[unit.id] = "other"

    def empty_stage() -> dict[str, Any]:
        return {"attempts": 0, "correct": 0, "duration_ms": 0, "days": set()}

    stats: dict[str, dict[str, Any]] = defaultdict(empty_stage)
    for attempt in attempts:
        question = questions.get(attempt.question_id)
        if question is None:
            continue
        mapped_stage = unit_to_stage.get(question.unit_id)
        if mapped_stage is None:
            continue
        bucket = stats[mapped_stage]
        bucket["attempts"] += 1
        if attempt.correct:
            bucket["correct"] += 1
        bucket["duration_ms"] += max(0, int(attempt.duration_ms or 0))
        bucket["days"].add(local_date(attempt.created_at))

    for row in stage_rows:
        bucket = stats[row["id"]]
        total_items = row["unit_total"] + row["lesson_total"]
        done_items = row["unit_completed"] + row["lesson_completed"]
        row.update(
            {
                "attempts": bucket["attempts"],
                "correct": bucket["correct"],
                "accuracy": _accuracy(bucket["correct"], bucket["attempts"]),
                "study_minutes": bucket["duration_ms"] // 60_000,
                "active_days": len(bucket["days"]),
                "progress_percent": round(done_items / total_items * 100) if total_items else 0,
            }
        )
    return stage_rows


def _track_stats(
    attempts: Sequence[QuestionAttempt],
    questions: dict[str, Question],
    units: Sequence[Unit],
) -> dict[str, dict[str, Any]]:
    unit_by_id = {unit.id: unit for unit in units}

    def empty_track() -> dict[str, int]:
        return {"attempts": 0, "correct": 0, "duration_ms": 0}

    stats: dict[str, dict[str, int]] = defaultdict(empty_track)
    for attempt in attempts:
        question = questions.get(attempt.question_id)
        if question is None:
            continue
        unit = unit_by_id.get(question.unit_id)
        if unit is None:
            continue
        bucket = stats[unit.track]
        bucket["attempts"] += 1
        if attempt.correct:
            bucket["correct"] += 1
        bucket["duration_ms"] += max(0, int(attempt.duration_ms or 0))
    return {
        track: {
            "attempts": bucket["attempts"],
            "correct": bucket["correct"],
            "accuracy": _accuracy(bucket["correct"], bucket["attempts"]),
            "study_minutes": bucket["duration_ms"] // 60_000,
        }
        for track, bucket in stats.items()
    }


def _question_type_stats(
    attempts: Sequence[QuestionAttempt],
    questions: dict[str, Question],
) -> list[dict[str, Any]]:
    stats: dict[str, dict[str, int]] = defaultdict(lambda: {"attempts": 0, "correct": 0})
    for attempt in attempts:
        question = questions.get(attempt.question_id)
        if question is None:
            continue
        bucket = stats[question.type]
        bucket["attempts"] += 1
        if attempt.correct:
            bucket["correct"] += 1

    def sort_key(qtype: str) -> tuple[int, str]:
        return (
            QUESTION_TYPE_ORDER.index(qtype) if qtype in QUESTION_TYPE_ORDER else 99,
            qtype,
        )

    return [
        {
            "type": qtype,
            "label": QUESTION_TYPE_LABELS.get(qtype, qtype),
            "attempts": bucket["attempts"],
            "correct": bucket["correct"],
            "accuracy": _accuracy(bucket["correct"], bucket["attempts"]),
        }
        for qtype, bucket in sorted(stats.items(), key=lambda item: sort_key(item[0]))
    ]


def build_learning_insights(
    *,
    attempts: Sequence[QuestionAttempt],
    review_logs: Sequence[ReviewLog],
    questions: dict[str, Question],
    units: Sequence[Unit],
    unit_progress: Sequence[UnitProgress],
    lesson_progress: Sequence[LessonProgress],
    today: date,
    content_dir: Path,
) -> dict[str, Any]:
    """Compute time, curriculum-stage, track and question-type breakdowns."""

    completion = _completion_counts(unit_progress, lesson_progress, today)
    periods: dict[str, dict[str, Any]] = {}
    for key in ("today", "week", "month", "all"):
        row = _period_stats(attempts, review_logs, today, key)
        row.update(completion[key])
        periods[key] = row

    return {
        "periods": periods,
        "daily_trend": _daily_trend(attempts, review_logs, today),
        "weekly_trend": _weekly_trend(attempts, review_logs, today),
        "stages": _stage_breakdown(
            attempts, questions, units, unit_progress, lesson_progress, content_dir
        ),
        "question_types": _question_type_stats(attempts, questions),
        "track_stats": _track_stats(attempts, questions, units),
    }
