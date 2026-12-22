"""Deterministic FSRS-style scheduler used by the learning loop.

This is a self-contained implementation based on the FSRS-4.5 formulas and
default weights.  It intentionally avoids a third-party dependency so the
behaviour is reproducible on every platform and can be unit-tested with fixed
timestamps (see spec 003, NFR-L02).
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

DESIRED_RETENTION = 0.90
FACTOR = 19.0 / 81.0
DECAY = -0.5

# FSRS-4.5 default weights (w0 ... w18).
WEIGHTS: tuple[float, ...] = (
    0.4072,
    1.1829,
    3.1262,
    15.4722,
    7.2102,
    0.5316,
    1.0651,
    0.0234,
    1.616,
    0.1544,
    1.0824,
    1.9813,
    0.0953,
    0.2975,
    2.2042,
    0.2407,
    2.9466,
    0.5034,
    0.6567,
)

RATING_AGAIN = 1
RATING_HARD = 2
RATING_GOOD = 3
RATING_EASY = 4

STATE_NAMES = {
    RATING_AGAIN: "again",
    RATING_HARD: "hard",
    RATING_GOOD: "good",
    RATING_EASY: "easy",
}


@dataclass(frozen=True)
class CardSnapshot:
    stability: float = 0.0
    difficulty: float = 0.0
    reps: int = 0
    lapses: int = 0
    state: str = "new"
    due_at: datetime | None = None
    last_review_at: datetime | None = None


@dataclass(frozen=True)
class ScheduledReview:
    card: CardSnapshot
    rating: int
    interval_days: float
    retrievability_before: float

    @property
    def next_due_at(self) -> datetime:
        assert self.card.due_at is not None
        return self.card.due_at


def as_utc(value: datetime | None) -> datetime | None:
    """Normalise SQLite's naive datetimes and callers' aware datetimes to UTC."""
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def initial_stability(rating: int) -> float:
    _validate_rating(rating)
    return WEIGHTS[rating - 1]


def initial_difficulty(rating: int, weights: tuple[float, ...] = WEIGHTS) -> float:
    _validate_rating(rating)
    value = weights[4] - math.exp(weights[5] * (rating - 1)) + 1.0
    return _clamp(value, 1.0, 10.0)


def retrievability(elapsed_days: float, stability: float) -> float:
    if stability <= 0:
        return 0.0
    return (1.0 + FACTOR * max(0.0, elapsed_days) / stability) ** DECAY


def next_interval_days(stability: float, desired_retention: float = DESIRED_RETENTION) -> int:
    """Convert stability into an interval of whole days for the target retention."""
    if stability <= 0:
        return 1
    raw = stability / FACTOR * (desired_retention ** (1.0 / DECAY) - 1.0)
    return max(1, int(round(raw)))


def _next_difficulty(difficulty: float, rating: int) -> float:
    next_d = WEIGHTS[7] * initial_difficulty(RATING_EASY) + (1 - WEIGHTS[7]) * (
        difficulty - WEIGHTS[6] * (rating - 3)
    )
    return _clamp(next_d, 1.0, 10.0)


def _next_recall_stability(
    difficulty: float, stability: float, rating: int, previous_retrievability: float
) -> float:
    hard_penalty = WEIGHTS[15] if rating == RATING_HARD else 1.0
    easy_bonus = WEIGHTS[16] if rating == RATING_EASY else 1.0
    growth = (
        math.exp(WEIGHTS[8])
        * (11 - difficulty)
        * (stability ** (-WEIGHTS[9]))
        * (math.exp(WEIGHTS[10] * (1 - previous_retrievability)) - 1)
        * hard_penalty
        * easy_bonus
    )
    return max(0.1, stability * (1 + growth))


def _next_forget_stability(
    difficulty: float, stability: float, previous_retrievability: float
) -> float:
    factor = (
        WEIGHTS[11]
        * (difficulty ** (-WEIGHTS[12]))
        * ((stability + 1) ** WEIGHTS[13] - 1)
        * math.exp(WEIGHTS[14] * (1 - previous_retrievability))
    )
    return max(0.1, factor)


def _validate_rating(rating: int) -> None:
    if rating not in STATE_NAMES:
        raise ValueError(f"rating must be 1..4, got {rating}")


def schedule(
    card: CardSnapshot,
    rating: int,
    now: datetime | None = None,
    desired_retention: float = DESIRED_RETENTION,
) -> ScheduledReview:
    """Apply one rating to a card and return the new snapshot.

    Ratings follow the FSRS convention: 1=Again, 2=Hard, 3=Good, 4=Easy.
    Again schedules a short relearning step (10 minutes); the other ratings
    schedule at least one whole day in the future.
    """
    _validate_rating(rating)
    current = as_utc(now) or datetime.now(UTC)
    previous_last = as_utc(card.last_review_at)
    elapsed_days = 0.0
    if previous_last is not None:
        elapsed_days = max(0.0, (current - previous_last).total_seconds() / 86400.0)

    previous_state = card.state or "new"
    if previous_state == "new" or card.stability <= 0:
        stability = initial_stability(rating)
        difficulty = initial_difficulty(rating)
        previous_retrievability = 0.0
    else:
        previous_retrievability = retrievability(elapsed_days, card.stability)
        difficulty = _next_difficulty(card.difficulty, rating)
        if rating == RATING_AGAIN:
            stability = _next_forget_stability(
                difficulty, card.stability, previous_retrievability
            )
        else:
            stability = _next_recall_stability(
                difficulty, card.stability, rating, previous_retrievability
            )

    lapses = card.lapses
    if rating == RATING_AGAIN:
        lapses += 1
        state = "relearning" if previous_state == "review" else "learning"
        interval_days = 10.0 / 1440.0
        due_at = current + timedelta(minutes=10)
    else:
        is_review_state = previous_state in {"review", "relearning"} or rating >= 3
        state = "review" if is_review_state else "learning"
        interval_days = float(next_interval_days(stability, desired_retention))
        due_at = current + timedelta(days=interval_days)

    new_card = CardSnapshot(
        stability=stability,
        difficulty=difficulty,
        reps=card.reps + 1,
        lapses=lapses,
        state=state,
        due_at=due_at,
        last_review_at=current,
    )
    return ScheduledReview(
        card=new_card,
        rating=rating,
        interval_days=interval_days,
        retrievability_before=previous_retrievability,
    )
