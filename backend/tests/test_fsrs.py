from datetime import UTC, datetime, timedelta

from app.services import fsrs


def test_first_review_intervals_are_monotonic():
    now = datetime(2026, 12, 22, 10, 0, tzinfo=UTC)
    results = {
        rating: fsrs.schedule(fsrs.CardSnapshot(), rating, now) for rating in range(1, 5)
    }
    assert results[1].interval_days < 1
    assert results[2].interval_days <= results[3].interval_days < results[4].interval_days
    assert results[2].card.due_at is not None
    assert results[4].card.due_at is not None
    assert results[2].card.due_at < results[4].card.due_at


def test_schedule_is_deterministic_and_retention_moves_due_date():
    now = datetime(2026, 12, 22, 10, 0, tzinfo=UTC)
    card = fsrs.CardSnapshot(
        stability=5.0,
        difficulty=5.0,
        reps=2,
        lapses=0,
        state="review",
        due_at=now - timedelta(days=1),
        last_review_at=now - timedelta(days=5),
    )
    first = fsrs.schedule(card, fsrs.RATING_GOOD, now)
    second = fsrs.schedule(card, fsrs.RATING_GOOD, now)
    assert first == second
    assert first.card.stability >= card.stability
    assert first.interval_days >= 1
    assert first.next_due_at == now + timedelta(days=first.interval_days)


def test_again_is_short_and_lapses_after_review():
    now = datetime(2026, 12, 22, 10, 0, tzinfo=UTC)
    card = fsrs.CardSnapshot(
        stability=5.0,
        difficulty=5.0,
        reps=3,
        lapses=0,
        state="review",
        due_at=now,
        last_review_at=now - timedelta(days=3),
    )
    result = fsrs.schedule(card, fsrs.RATING_AGAIN, now)
    assert result.interval_days < 1
    assert result.card.state == "relearning"
    assert result.card.lapses == 1
    assert result.next_due_at == now + timedelta(minutes=10)


def test_hard_good_easy_ordering_for_review_card():
    now = datetime(2026, 12, 22, 10, 0, tzinfo=UTC)
    base = fsrs.CardSnapshot(
        stability=4.0,
        difficulty=6.0,
        reps=2,
        lapses=0,
        state="review",
        due_at=now - timedelta(days=2),
        last_review_at=now - timedelta(days=2),
    )
    hard = fsrs.schedule(base, fsrs.RATING_HARD, now)
    good = fsrs.schedule(base, fsrs.RATING_GOOD, now)
    easy = fsrs.schedule(base, fsrs.RATING_EASY, now)
    assert hard.card.stability < good.card.stability < easy.card.stability
    assert hard.interval_days <= good.interval_days <= easy.interval_days


def test_retrievability_decreases_over_time():
    assert fsrs.retrievability(0, 5) == 1.0
    assert fsrs.retrievability(5, 5) < fsrs.retrievability(1, 5)
