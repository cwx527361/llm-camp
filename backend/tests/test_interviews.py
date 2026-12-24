def _answer_current(client, session_id, response="A", self_rating=None, timed_out=False):
    payload = {"response": response, "timed_out": timed_out}
    if self_rating is not None:
        payload["self_rating"] = self_rating
    if timed_out:
        payload["response"] = None
    return client.post(f"/api/interviews/{session_id}/answers", json=payload)


def test_interview_meta_and_rapid_complete_flow(client):
    meta = client.get("/api/interviews/meta")
    assert meta.status_code == 200
    body = meta.json()
    assert [mode["id"] for mode in body["modes"]] == [
        "rapid",
        "oral",
        "project",
        "system",
        "full",
    ]
    assert body["preset_counts"]["project"] >= 3
    assert body["preset_counts"]["system"] >= 3

    created = client.post("/api/interviews", json={"mode": "rapid", "count": 3})
    assert created.status_code == 201, created.text
    session = created.json()
    session_id = session["id"]
    assert session["status"] == "in_progress"
    assert session["total_items"] == 3
    assert session["current_index"] == 0
    current = session["current_item"]
    assert current["item_type"] == "objective"
    assert current["answered"] is False
    assert current["payload"]["type"] in {"single", "multi", "cloze"}
    if current["payload"]["type"] in {"single", "multi"}:
        assert current["payload"]["options"]
    assert "answer" not in current["payload"]
    assert "explanation_md" not in current["payload"]

    answered = _answer_current(client, session_id, response="A")
    assert answered.status_code == 200, answered.text
    state = answered.json()
    assert state["current_item"]["answered"] is True
    assert state["current_item"]["score"] in (0, 100)
    assert "answer" in state["current_item"]["payload"]

    # 重复提交同一题应被拒绝
    duplicate = _answer_current(client, session_id, response="A")
    assert duplicate.status_code == 409

    for _ in range(2):
        nxt = client.post(f"/api/interviews/{session_id}/next")
        assert nxt.status_code == 200
        state = nxt.json()
        if state["status"] == "in_progress":
            assert _answer_current(client, session_id, response="A").status_code == 200

    final = client.post(f"/api/interviews/{session_id}/next").json()
    assert final["status"] == "completed"
    assert final["total_score"] is not None
    assert final["completed_at"]

    report = client.get(f"/api/interviews/{session_id}/report")
    assert report.status_code == 200
    report_body = report.json()
    assert report_body["total_items"] == 3
    assert report_body["answered_count"] == 3
    assert len(report_body["items"]) == 3
    assert report_body["dimensions"]
    assert all(item["answered"] for item in report_body["items"])
    first_feedback = report_body["items"][0]["feedback"]
    assert (
        first_feedback.get("answer") is not None
        or first_feedback.get("answers")
        or first_feedback.get("explanation_md")
    )

    markdown = client.get(f"/api/interviews/{session_id}/report.md")
    assert markdown.status_code == 200
    assert "text/markdown" in markdown.headers["content-type"]
    assert "# LLM Camp 模拟面试报告" in markdown.text
    assert "## 逐题记录" in markdown.text
    assert "### 1." in markdown.text

    history = client.get("/api/interviews", params={"mode": "rapid"}).json()
    assert history["total"] == 1
    assert history["items"][0]["id"] == session_id
    assert history["items"][0]["status"] == "completed"
    assert history["items"][0]["total_score"] == final["total_score"]


def test_project_mode_follow_ups_and_recommendations(client):
    created = client.post("/api/interviews", json={"mode": "project", "count": 2})
    assert created.status_code == 201
    state = created.json()
    session_id = state["id"]
    assert state["total_items"] == 2
    current = state["current_item"]
    assert current["item_type"] == "project"
    assert "follow_ups" not in current["payload"]

    answered = _answer_current(client, session_id, response="先做小 batch 过拟合", self_rating=2)
    assert answered.status_code == 200
    item = answered.json()["current_item"]
    assert item["score"] == 40.0
    assert item["self_rating"] == 2
    assert len(item["payload"]["follow_ups"]) >= 2
    assert item["payload"]["key_points"]

    nxt = client.post(f"/api/interviews/{session_id}/next").json()
    assert nxt["current_index"] == 1
    second = _answer_current(client, session_id, response="对照实验", self_rating=4)
    assert second.status_code == 200
    done = client.post(f"/api/interviews/{session_id}/next").json()
    assert done["status"] == "completed"

    report = client.get(f"/api/interviews/{session_id}/report").json()
    assert report["total_score"] == 60.0
    assert any(item["tag"] for item in report["weak_tags"])
    assert report["recommended_units"]
    first_feedback = report["items"][0]["feedback"]
    assert len(first_feedback["follow_ups"]) >= 2
    assert report["items"][0]["feedback"]["rubric_hint"]


def test_timeout_oral_abandon_and_validation(client):
    created = client.post("/api/interviews", json={"mode": "oral", "count": 1}).json()
    session_id = created["id"]
    assert created["current_item"]["item_type"] == "oral"
    assert "key_points" not in created["current_item"]["payload"]

    timed = _answer_current(client, session_id, timed_out=True).json()
    assert timed["current_item"]["timed_out"] is True
    assert timed["current_item"]["score"] == 0.0
    completed = client.post(f"/api/interviews/{session_id}/next").json()
    assert completed["status"] == "completed"
    report = client.get(f"/api/interviews/{session_id}/report").json()
    assert report["total_score"] == 0.0
    assert report["items"][0]["timed_out"] is True

    oral = client.post("/api/interviews", json={"mode": "oral", "count": 1}).json()
    missing_rating = _answer_current(client, oral["id"], response="我的回答")
    assert missing_rating.status_code == 422
    with_rating = _answer_current(client, oral["id"], response="我的回答", self_rating=4)
    assert with_rating.status_code == 200
    assert with_rating.json()["current_item"]["score"] == 80.0
    assert with_rating.json()["current_item"]["payload"]["key_points"]

    abandoned = client.post("/api/interviews", json={"mode": "oral", "count": 1}).json()
    response = client.post(f"/api/interviews/{abandoned['id']}/abandon")
    assert response.status_code == 200
    assert response.json()["status"] == "abandoned"
    assert client.get(f"/api/interviews/{abandoned['id']}/report").status_code == 409

    assert client.post("/api/interviews", json={"mode": "unknown"}).status_code == 422
    assert client.get("/api/interviews/no-such-session").status_code == 404


def test_full_mode_mixes_types(client):
    created = client.post("/api/interviews", json={"mode": "full"})
    assert created.status_code == 201
    body = created.json()
    assert body["total_items"] == 8
    types = {item["item_type"] for item in body["items"]}
    assert types == {"objective", "oral", "project", "system"}
