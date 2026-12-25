from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, date, datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.serializers import card_dict, iso, question_dict, unit_summary
from app.db.models import (
    FsrsCard,
    LessonProgress,
    Mistake,
    Question,
    QuestionAttempt,
    ReviewLog,
    StudyTask,
    Unit,
    UnitProgress,
    utcnow,
)
from app.db.session import get_db
from app.services import fsrs
from app.services.grading import UnsupportedQuestionType, grade_question
from app.services.learning_insights import build_learning_insights
from app.services.progress import get_or_create_daily_stat, local_date

router = APIRouter(tags=["learning"])

TRACK_ORDER = {"tool": 0, "principle": 1, "frontier": 2}
TRACK_LABELS = {"tool": "工具线", "principle": "原理线", "frontier": "前沿线"}

DIMENSIONS: list[tuple[str, str, set[str]]] = [
    (
        "attention",
        "注意力",
        {"attention", "softmax", "gqa", "mha", "mqa", "mla", "kv-cache", "flash"},
    ),
    (
        "position",
        "位置编码",
        {"position", "positional", "rope", "embedding", "alibi", "yarn"},
    ),
    (
        "normalization",
        "归一化",
        {"normalization", "rmsnorm", "layernorm", "pre-ln", "post-ln"},
    ),
    (
        "training",
        "训练",
        {"training", "pretrain", "sft", "lora", "dpo", "ppo", "grpo", "rl", "rlvr", "distillation"},
    ),
    (
        "inference",
        "推理",
        {"inference", "quantization", "speculative", "vllm", "serving", "decoding", "sampling"},
    ),
    (
        "application",
        "应用工程",
        {
            "agent",
            "rag",
            "mcp",
            "tool",
            "tool-use",
            "context",
            "harness",
            "eval",
            "evals",
            "security",
        },
    ),
]

WEEKDAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]


def _as_aware(value: datetime | None) -> datetime:
    return fsrs.as_utc(value) or datetime.min.replace(tzinfo=UTC)


class AttemptRequest(BaseModel):
    answer: Any = None
    self_score: int | None = Field(default=None, ge=0, le=5)
    confidence: str | None = Field(default=None, max_length=16)
    duration_ms: int = Field(default=0, ge=0, le=86_400_000)
    mode: str = Field(default="practice", max_length=16)


class ReviewRequest(BaseModel):
    rating: int = Field(ge=1, le=4)
    duration_ms: int = Field(default=0, ge=0, le=86_400_000)


def _get_question_or_404(db: Session, question_id: str) -> Question:
    question = db.get(Question, question_id)
    if question is None:
        raise HTTPException(status_code=404, detail=f"question not found: {question_id}")
    return question


def _accuracy(correct: int, total: int) -> float:
    return round(correct / total * 100, 1) if total else 0.0


def _mistake_response(question: Question, mistake: Mistake) -> dict[str, Any]:
    return {
        "question": question_dict(question),
        "wrong_count": mistake.wrong_count,
        "last_wrong_at": iso(mistake.last_wrong_at),
        "resolved_at": iso(mistake.resolved_at),
        "resolved": mistake.resolved_at is not None,
    }


@router.post("/questions/{question_id}/attempt")
def submit_attempt(
    question_id: str, payload: AttemptRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    question = _get_question_or_404(db, question_id)
    now = utcnow()

    if question.type == "code":
        raise HTTPException(
            status_code=400,
            detail="code questions are graded by the lab runner (spec 004)",
        )
    if question.type == "oral":
        if payload.self_score is None:
            raise HTTPException(
                status_code=400,
                detail="self_score (0-5) is required for oral questions",
            )
        correct = payload.self_score >= 3
        stored_response: Any = {"text": payload.answer, "self_score": payload.self_score}
    else:
        if payload.answer is None:
            raise HTTPException(status_code=400, detail="answer is required")
        try:
            correct = grade_question(question, payload.answer)
        except UnsupportedQuestionType as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        stored_response = {"answer": payload.answer}

    attempt = QuestionAttempt(
        question_id=question.id,
        mode=payload.mode or "practice",
        response=stored_response,
        correct=correct,
        confidence=payload.confidence,
        duration_ms=payload.duration_ms,
        created_at=now,
    )
    db.add(attempt)
    db.flush()

    in_mistakes = False
    if not correct:
        in_mistakes = True
        mistake = db.get(Mistake, question.id)
        if mistake is None:
            mistake = Mistake(
                question_id=question.id,
                wrong_count=1,
                last_wrong_at=now,
                resolved_at=None,
            )
            db.add(mistake)
        else:
            mistake.wrong_count += 1
            mistake.last_wrong_at = now
            mistake.resolved_at = None

    card = db.get(FsrsCard, question.id)
    if not correct:
        if card is None:
            card = FsrsCard(
                question_id=question.id,
                due_at=now,
                stability=0.0,
                difficulty=0.0,
                reps=0,
                lapses=0,
                state="new",
                last_review_at=None,
            )
            db.add(card)
        else:
            card.due_at = now
            if card.state == "review":
                card.state = "relearning"
            elif card.state == "new":
                card.state = "learning"
        in_mistakes = True

    stat = get_or_create_daily_stat(db, day=local_date(now))
    stat.reviews += 1
    if correct:
        stat.correct += 1
    stat.study_minutes += payload.duration_ms // 60_000

    db.commit()
    return {
        "attempt_id": attempt.id,
        "question_id": question.id,
        "correct": correct,
        "answer": question.answer,
        "explanation_md": question.explanation_md,
        "source": question.source,
        "payload": question.payload or {},
        "in_mistakes": in_mistakes,
        "fsrs": card_dict(card) if card is not None else None,
        "attempted_at": iso(now),
    }


@router.get("/review/due")
def list_due_reviews(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    now = utcnow()
    cards = db.scalars(select(FsrsCard)).all()
    due_cards = [
        card for card in cards if _as_aware(card.due_at) <= now
    ]
    due_cards.sort(key=lambda card: _as_aware(card.due_at))
    items: list[dict[str, Any]] = []
    for card in due_cards[:limit]:
        question = db.get(Question, card.question_id)
        if question is None:
            continue
        items.append({"question": question_dict(question), "card": card_dict(card)})
    return {"items": items, "total": len(due_cards)}


@router.post("/review/{question_id}")
def submit_review(
    question_id: str, payload: ReviewRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    question = _get_question_or_404(db, question_id)
    now = utcnow()
    card = db.get(FsrsCard, question_id)
    before = (
        fsrs.CardSnapshot(
            stability=card.stability,
            difficulty=card.difficulty,
            reps=card.reps,
            lapses=card.lapses,
            state=card.state,
            due_at=fsrs.as_utc(card.due_at),
            last_review_at=fsrs.as_utc(card.last_review_at),
        )
        if card is not None
        else fsrs.CardSnapshot()
    )
    scheduled = fsrs.schedule(before, payload.rating, now)
    updated = scheduled.card
    due_at = updated.due_at
    if due_at is None:
        raise HTTPException(status_code=500, detail="scheduler did not produce due_at")

    if card is None:
        card = FsrsCard(
            question_id=question_id,
            due_at=due_at,
            stability=updated.stability,
            difficulty=updated.difficulty,
            reps=updated.reps,
            lapses=updated.lapses,
            state=updated.state,
            last_review_at=updated.last_review_at,
        )
        db.add(card)
    else:
        card.due_at = due_at
        card.stability = updated.stability
        card.difficulty = updated.difficulty
        card.reps = updated.reps
        card.lapses = updated.lapses
        card.state = updated.state
        card.last_review_at = updated.last_review_at

    log = ReviewLog(
        question_id=question_id,
        rating=payload.rating,
        state_before=before.state,
        state_after=updated.state,
        duration_ms=payload.duration_ms,
        created_at=now,
    )
    db.add(log)
    db.flush()

    if payload.rating <= fsrs.RATING_HARD:
        mistake = db.get(Mistake, question_id)
        if mistake is None:
            mistake = Mistake(
                question_id=question_id,
                wrong_count=1 if payload.rating == fsrs.RATING_AGAIN else 0,
                last_wrong_at=now,
                resolved_at=None,
            )
            db.add(mistake)
        else:
            if payload.rating == fsrs.RATING_AGAIN:
                mistake.wrong_count += 1
            mistake.last_wrong_at = now
            mistake.resolved_at = None

    stat = get_or_create_daily_stat(db, day=local_date(now))
    stat.reviews += 1
    if payload.rating >= fsrs.RATING_GOOD:
        stat.correct += 1
    stat.study_minutes += payload.duration_ms // 60_000

    db.commit()
    return {
        "log_id": log.id,
        "question_id": question.id,
        "rating": payload.rating,
        "card": card_dict(card),
        "next_due_at": iso(due_at),
        "interval_days": scheduled.interval_days,
    }


@router.get("/mistakes")
def list_mistakes(
    include_resolved: bool = False,
    tag: str | None = None,
    difficulty: Annotated[int | None, Query(ge=1, le=5)] = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    rows = db.scalars(select(Mistake).order_by(Mistake.last_wrong_at.desc())).all()
    items: list[dict[str, Any]] = []
    for mistake in rows:
        if not include_resolved and mistake.resolved_at is not None:
            continue
        question = db.get(Question, mistake.question_id)
        if question is None:
            continue
        if tag and tag not in (question.tags or []):
            continue
        if difficulty is not None and question.difficulty != difficulty:
            continue
        items.append(_mistake_response(question, mistake))
    return {"items": items, "total": len(items)}


@router.post("/mistakes/{question_id}/resolve")
def resolve_mistake(question_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    mistake = db.get(Mistake, question_id)
    if mistake is None:
        raise HTTPException(status_code=404, detail=f"mistake not found: {question_id}")
    mistake.resolved_at = utcnow()
    db.commit()
    question = db.get(Question, question_id)
    return {
        "question_id": question_id,
        "resolved_at": iso(mistake.resolved_at),
        "question": question_dict(question) if question else None,
    }


def _compute_streak(study_dates: set[date], today: date) -> int:
    cursor = today
    if today not in study_dates:
        cursor = today - timedelta(days=1)
        if cursor not in study_dates:
            return 0
    streak = 0
    while cursor in study_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def _accuracy_window(
    attempts: Sequence[QuestionAttempt], today: date, days: int | None
) -> dict[str, Any]:
    selected = attempts
    if days is not None:
        start = today - timedelta(days=days - 1)
        selected = [a for a in attempts if local_date(a.created_at) >= start]
    total = len(selected)
    correct = sum(1 for a in selected if a.correct)
    return {"total": total, "correct": correct, "accuracy": _accuracy(correct, total)}


@router.get("/dashboard")
def get_dashboard(request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    now = utcnow()
    today = local_date(now)
    units = db.scalars(select(Unit)).all()
    progress_rows = db.scalars(select(UnitProgress)).all()
    progress_map = {p.unit_id: p for p in progress_rows}
    done_ids = {p.unit_id for p in progress_rows if p.status == "done"}
    attempts = db.scalars(select(QuestionAttempt).order_by(QuestionAttempt.created_at)).all()
    review_logs = db.scalars(select(ReviewLog)).all()
    cards = db.scalars(select(FsrsCard)).all()
    mistakes = db.scalars(select(Mistake)).all()
    study_tasks = db.scalars(
        select(StudyTask)
        .where(StudyTask.date == today.isoformat())
        .order_by(StudyTask.id)
    ).all()
    questions = {q.id: q for q in db.scalars(select(Question)).all()}

    # Today's tasks ---------------------------------------------------------
    due_now = sum(1 for c in cards if _as_aware(c.due_at) <= now)
    ordered_units = sorted(
        units,
        key=lambda u: (TRACK_ORDER.get(u.track, 9), u.stage, u.order, u.id),
    )
    next_unit_obj: Unit | None = None
    available_count = 0
    for unit in ordered_units:
        if unit.id in done_ids:
            continue
        prereqs_ok = all(pre in done_ids for pre in (unit.prerequisites or []))
        if prereqs_ok:
            available_count += 1
            if next_unit_obj is None:
                next_unit_obj = unit

    next_unit = (
        unit_summary(next_unit_obj, progress_map.get(next_unit_obj.id))
        if next_unit_obj is not None
        else None
    )

    attempt_counts: dict[str, int] = {}
    for attempt in attempts:
        attempt_counts[attempt.question_id] = attempt_counts.get(attempt.question_id, 0) + 1
    oral_questions = [q for q in questions.values() if q.type == "oral"]
    oral_questions.sort(
        key=lambda q: (
            0 if next_unit_obj is not None and q.unit_id == next_unit_obj.id else 1,
            attempt_counts.get(q.id, 0),
            q.id,
        )
    )
    oral_question: dict[str, Any] | None = None
    if oral_questions:
        chosen = oral_questions[0]
        unit_owner = next((u for u in units if u.id == chosen.unit_id), None)
        oral_question = {
            "id": chosen.id,
            "unit_id": chosen.unit_id,
            "unit_slug": unit_owner.slug if unit_owner else None,
            "unit_title": unit_owner.title if unit_owner else None,
            "stem_md": chosen.stem_md,
            "difficulty": chosen.difficulty,
        }

    # Mastery / accuracy ----------------------------------------------------
    dimension_rows = []
    for key, label, keywords in DIMENSIONS:
        relevant = [
            a
            for a in attempts
            if questions.get(a.question_id)
            and set(questions[a.question_id].tags or []) & keywords
        ]
        correct_here = sum(1 for a in relevant if a.correct)
        dimension_rows.append(
            {
                "key": key,
                "label": label,
                "value": _accuracy(correct_here, len(relevant)),
                "attempts": len(relevant),
                "correct": correct_here,
            }
        )

    tag_stats: dict[str, list[int]] = {}
    for attempt in attempts:
        question = questions.get(attempt.question_id)
        if question is None:
            continue
        for tag in question.tags or []:
            bucket = tag_stats.setdefault(tag, [0, 0])
            bucket[0] += 1
            if attempt.correct:
                bucket[1] += 1
    weak_tags: list[dict[str, Any]] = [
        {
            "tag": tag,
            "attempts": total,
            "correct": correct,
            "accuracy": _accuracy(correct, total),
        }
        for tag, (total, correct) in tag_stats.items()
    ]
    weak_tags.sort(key=lambda row: (row["accuracy"], -row["attempts"], row["tag"]))
    weak_tags = weak_tags[:5]

    # Streak & upcoming due ------------------------------------------------
    study_dates = {local_date(a.created_at) for a in attempts}
    study_dates.update(local_date(log.created_at) for log in review_logs)
    streak = _compute_streak(study_dates, today)

    forecast_counts: dict[date, int] = {}
    for card in cards:
        if card.due_at is None:
            continue
        due_day = local_date(card.due_at)
        if due_day < today:
            due_day = today
        if today <= due_day <= today + timedelta(days=6):
            forecast_counts[due_day] = forecast_counts.get(due_day, 0) + 1
    upcoming_due = []
    for offset in range(7):
        day = today + timedelta(days=offset)
        upcoming_due.append(
            {
                "date": day.isoformat(),
                "label": "今天" if offset == 0 else WEEKDAYS[day.weekday()],
                "count": forecast_counts.get(day, 0),
            }
        )

    track_rows = []
    for track_key in sorted({u.track for u in units}, key=lambda k: TRACK_ORDER.get(k, 9)):
        track_units = [u for u in units if u.track == track_key]
        done_here = sum(1 for u in track_units if u.id in done_ids)
        track_rows.append(
            {
                "track": track_key,
                "label": TRACK_LABELS.get(track_key, track_key),
                "total": len(track_units),
                "completed": done_here,
                "percent": round(done_here / len(track_units) * 100) if track_units else 0,
            }
        )

    lesson_progress = db.scalars(select(LessonProgress)).all()
    insights = build_learning_insights(
        attempts=attempts,
        review_logs=review_logs,
        questions=questions,
        units=units,
        unit_progress=progress_rows,
        lesson_progress=lesson_progress,
        today=today,
        content_dir=request.app.state.settings.content_dir,
    )
    track_stats = insights.pop("track_stats")
    empty_track = {"attempts": 0, "correct": 0, "accuracy": 0.0, "study_minutes": 0}
    for track_row in track_rows:
        track_row.update(track_stats.get(track_row["track"], empty_track))

    return {
        "date": today.isoformat(),
        "today": {
            "due_reviews": due_now,
            "next_unit": next_unit,
            "oral_question": oral_question,
            "tutor_tasks": [
                {
                    "id": task.id,
                    "title": task.title,
                    "description": task.description,
                    "minutes": task.minutes,
                    "done": task.done,
                }
                for task in study_tasks
            ],
        },
        "streak_days": streak,
        "accuracy": {
            "d7": _accuracy_window(attempts, today, 7),
            "d30": _accuracy_window(attempts, today, 30),
            "all": _accuracy_window(attempts, today, None),
        },
        "radar": dimension_rows,
        "weak_tags": weak_tags,
        "upcoming_due": upcoming_due,
        "tracks": track_rows,
        "totals": {
            "units": len(units),
            "units_completed": len(done_ids),
            "units_available": available_count,
            "questions": len(questions),
            "attempts": len(attempts),
            "open_mistakes": sum(1 for m in mistakes if m.resolved_at is None),
        },
        **insights,
    }
