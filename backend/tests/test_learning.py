from datetime import timedelta

from sqlalchemy import select

from app.db.models import FsrsCard, QuestionAttempt, ReviewLog, utcnow


def test_roadmap_locks_units_until_prerequisites_done(client):
    roadmap = client.get("/api/roadmap").json()
    states = {
        unit["id"]: unit["state"]
        for track in roadmap["tracks"]
        for unit in track["units"]
    }
    assert states["attn-01-softmax"] == "available"
    assert states["norm-01-rmsnorm"] == "locked"
    assert states["arch-01-gqa"] == "locked"


def test_wrong_attempt_enters_mistakes_and_review_queue(client):
    response = client.post(
        "/api/questions/q-attn-01-001/attempt",
        json={"answer": "A", "confidence": "fuzzy", "duration_ms": 12_000},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["correct"] is False
    assert body["answer"] == "B"
    assert "平移不变性" in body["explanation_md"]
    assert body["source"]["url"] == "https://transformers.run/c1/attention/"
    assert body["in_mistakes"] is True
    assert body["fsrs"] is not None

    due = client.get("/api/review/due").json()
    assert due["total"] == 1
    assert due["items"][0]["question"]["id"] == "q-attn-01-001"
    assert due["items"][0]["card"]["state"] == "new"

    mistakes = client.get("/api/mistakes").json()
    assert mistakes["total"] == 1
    assert mistakes["items"][0]["wrong_count"] == 1
    assert mistakes["items"][0]["question"]["id"] == "q-attn-01-001"

    dashboard = client.get("/api/dashboard").json()
    assert dashboard["today"]["due_reviews"] == 1
    assert dashboard["today"]["next_unit"]["slug"] == "token-01-tokenizer"
    assert dashboard["accuracy"]["all"] == {"total": 1, "correct": 0, "accuracy": 0.0}
    assert dashboard["weak_tags"]
    assert dashboard["streak_days"] == 1
    assert dashboard["upcoming_due"][0]["label"] == "今天"
    assert dashboard["upcoming_due"][0]["count"] == 1

    resolved = client.post("/api/mistakes/q-attn-01-001/resolve")
    assert resolved.status_code == 200
    assert client.get("/api/mistakes").json()["total"] == 0
    all_mistakes = client.get("/api/mistakes?include_resolved=true").json()
    assert all_mistakes["total"] == 1
    assert all_mistakes["items"][0]["resolved"] is True


def test_objective_and_oral_grading_updates_dashboard(client):
    cases = [
        ("q-attn-01-001", {"answer": "B"}, True),
        ("q-norm-01-002", {"answer": ["A", "B", "C"]}, True),
        ("q-attn-01-003", {"answer": " Z "}, True),
        ("q-attn-01-004", {"answer": "自述文本", "self_score": 4}, True),
    ]
    for question_id, payload, expected in cases:
        response = client.post(
            f"/api/questions/{question_id}/attempt",
            json={**payload, "confidence": "sure", "duration_ms": 6000},
        )
        assert response.status_code == 200, response.text
        assert response.json()["correct"] is expected

    oral_fail = client.post(
        "/api/questions/q-attn-01-004/attempt", json={"answer": "不会", "self_score": 1}
    )
    assert oral_fail.status_code == 200
    assert oral_fail.json()["correct"] is False

    # Option text is accepted as an alternative to a letter.
    by_text = client.post(
        "/api/questions/q-attn-01-001/attempt",
        json={"answer": "减去最大值"},
    )
    assert by_text.json()["correct"] is True

    dashboard = client.get("/api/dashboard").json()
    assert dashboard["accuracy"]["all"] == {"total": 6, "correct": 5, "accuracy": 83.3}
    assert dashboard["streak_days"] == 1
    radar = {row["key"]: row for row in dashboard["radar"]}
    assert radar["attention"]["attempts"] == 5
    assert radar["attention"]["correct"] == 4
    assert radar["attention"]["value"] == 80.0
    assert radar["normalization"]["attempts"] == 1
    assert radar["normalization"]["value"] == 100.0
    # Weak tags are sorted by ascending accuracy.
    assert dashboard["weak_tags"][0]["tag"] == "oral"
    assert dashboard["weak_tags"][0]["accuracy"] == 50.0
    assert dashboard["today"]["due_reviews"] == 1
    assert dashboard["totals"]["open_mistakes"] == 1


def test_review_rating_updates_fsrs_card_and_logs(client):
    wrong = client.post("/api/questions/q-norm-01-001/attempt", json={"answer": "B"})
    assert wrong.status_code == 200

    reviewed = client.post(
        "/api/review/q-norm-01-001", json={"rating": 3, "duration_ms": 30_000}
    )
    assert reviewed.status_code == 200
    payload = reviewed.json()
    assert payload["interval_days"] >= 1
    assert payload["card"]["state"] == "review"
    assert payload["card"]["reps"] == 1
    assert client.get("/api/review/due").json()["total"] == 0

    with client.app.state.session_factory() as session:
        card = session.get(FsrsCard, "q-norm-01-001")
        assert card is not None
        logs = session.scalars(select(ReviewLog)).all()
        assert len(logs) == 1
        assert logs[0].rating == 3
        assert logs[0].state_after == "review"
        card.due_at = utcnow() - timedelta(minutes=1)
        session.commit()

    assert client.get("/api/review/due").json()["total"] == 1
    again = client.post("/api/review/q-norm-01-001", json={"rating": 1})
    assert again.status_code == 200
    again_payload = again.json()
    assert again_payload["card"]["state"] == "relearning"
    assert again_payload["card"]["lapses"] == 1
    assert again_payload["interval_days"] < 1

    # Again (rating 1) keeps the item in the mistake book and increments wrong_count.
    mistakes = client.get("/api/mistakes").json()
    item = next(m for m in mistakes["items"] if m["question"]["id"] == "q-norm-01-001")
    assert item["wrong_count"] == 2

    with client.app.state.session_factory() as session:
        logs = session.scalars(select(ReviewLog).order_by(ReviewLog.id)).all()
        assert [log.rating for log in logs] == [3, 1]


def test_accuracy_windows_and_unit_completion(client):
    first = client.post("/api/questions/q-attn-01-001/attempt", json={"answer": "B"})
    assert first.status_code == 200
    with client.app.state.session_factory() as session:
        attempt = session.scalars(select(QuestionAttempt)).one()
        attempt.created_at = utcnow() - timedelta(days=10)
        session.commit()
    second = client.post("/api/questions/q-attn-01-001/attempt", json={"answer": "B"})
    assert second.status_code == 200

    dashboard = client.get("/api/dashboard").json()
    assert dashboard["accuracy"]["d7"] == {"total": 1, "correct": 1, "accuracy": 100.0}
    assert dashboard["accuracy"]["d30"] == {"total": 2, "correct": 2, "accuracy": 100.0}
    assert dashboard["accuracy"]["all"] == {"total": 2, "correct": 2, "accuracy": 100.0}

    completed = client.post("/api/units/attention-01-softmax/complete", json={"confidence": 4})
    assert completed.status_code == 200
    roadmap = client.get("/api/roadmap").json()
    states = {
        unit["id"]: unit["state"]
        for track in roadmap["tracks"]
        for unit in track["units"]
    }
    assert states["attn-01-softmax"] == "done"
    assert states["norm-01-rmsnorm"] == "available"
    assert states["arch-01-gqa"] == "available"
    assert roadmap["completed"] == 1

    undone = client.delete("/api/units/attention-01-softmax/complete")
    assert undone.status_code == 200
    assert undone.json()["progress"]["status"] == "not_started"
    roadmap = client.get("/api/roadmap").json()
    states = {
        unit["id"]: unit["state"]
        for track in roadmap["tracks"]
        for unit in track["units"]
    }
    assert states["norm-01-rmsnorm"] == "locked"
    assert roadmap["completed"] == 0


def test_dashboard_insights_cover_periods_stages_tracks_and_types(client):
    first = client.post(
        "/api/questions/q-attn-01-001/attempt",
        json={"answer": "B", "duration_ms": 60_000},
    )
    assert first.status_code == 200 and first.json()["correct"] is True
    second = client.post(
        "/api/questions/q-norm-01-002/attempt",
        json={"answer": ["A", "B", "C"], "duration_ms": 30_000},
    )
    assert second.status_code == 200 and second.json()["correct"] is True
    reviewed = client.post(
        "/api/review/q-attn-01-001", json={"rating": 3, "duration_ms": 120_000}
    )
    assert reviewed.status_code == 200
    completed = client.post(
        "/api/units/attention-01-softmax/complete", json={"confidence": 4}
    )
    assert completed.status_code == 200

    dashboard = client.get("/api/dashboard").json()

    periods = dashboard["periods"]
    assert list(periods) == ["today", "week", "month", "all"]
    for key in periods:
        row = periods[key]
        assert row["label"] in {"今日", "本周", "本月", "全部"}
        assert row["attempts"] == 2
        assert row["correct"] == 2
        assert row["accuracy"] == 100.0
        assert row["review_logs"] == 1
        assert row["total_activities"] == 3
        assert row["study_minutes"] == 3
        assert row["active_days"] == 1
        assert row["units_completed"] == 1
        assert row["lessons_completed"] == 0
    assert periods["today"]["range_label"] == periods["today"]["end_date"][5:]
    assert periods["week"]["start_date"] is not None
    assert periods["month"]["range_label"] == periods["month"]["end_date"][:7]
    assert periods["all"]["start_date"] is None
    assert periods["all"]["range_label"] == "全部时间"

    assert len(dashboard["daily_trend"]) == 14
    today_row = dashboard["daily_trend"][-1]
    assert today_row["label"] == "今天"
    assert today_row["attempts"] == 2
    assert today_row["correct"] == 2
    assert today_row["review_logs"] == 1
    assert today_row["total_activities"] == 3
    assert today_row["study_minutes"] == 3

    assert len(dashboard["weekly_trend"]) == 8
    current_week = dashboard["weekly_trend"][-1]
    assert current_week["is_current"] is True
    assert current_week["attempts"] == 2
    assert current_week["review_logs"] == 1
    assert current_week["total_activities"] == 3

    stages = {row["id"]: row for row in dashboard["stages"]}
    assert [row["id"] for row in dashboard["stages"]] == [
        "foundation",
        "modern-llm",
        "pretrain",
        "posttrain",
        "inference",
        "frontier",
    ]
    assert stages["foundation"]["short_title"] == "Transformer 基础"
    assert stages["foundation"]["attempts"] == 1
    assert stages["foundation"]["accuracy"] == 100.0
    assert stages["foundation"]["unit_completed"] == 1
    assert stages["foundation"]["unit_total"] == 3
    assert stages["foundation"]["lesson_total"] == 1
    assert stages["foundation"]["progress_percent"] == 25
    assert stages["modern-llm"]["attempts"] == 1
    assert stages["modern-llm"]["correct"] == 1
    assert stages["frontier"]["unit_total"] == 0
    assert stages["frontier"]["lesson_total"] == 3

    tracks = {row["track"]: row for row in dashboard["tracks"]}
    assert tracks["tool"]["attempts"] == 1
    assert tracks["tool"]["accuracy"] == 100.0
    assert tracks["tool"]["study_minutes"] == 1
    assert tracks["principle"]["attempts"] == 1
    assert tracks["principle"]["accuracy"] == 100.0

    types = {row["type"]: row for row in dashboard["question_types"]}
    assert types["single"]["attempts"] == 1
    assert types["multi"]["attempts"] == 1
    assert types["single"]["label"] == "单选题"
    assert types["multi"]["label"] == "多选题"
