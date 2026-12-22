def test_roadmap_and_unit(client):
    roadmap = client.get("/api/roadmap")
    assert roadmap.status_code == 200
    data = roadmap.json()
    assert data["total"] >= 3
    tracks = {t["track"] for t in data["tracks"]}
    assert {"tool", "principle"} <= tracks

    unit = client.get("/api/units/attention-01-softmax")
    assert unit.status_code == 200
    body = unit.json()
    assert body["title"] == "Softmax 与注意力分数"
    assert "## 直觉" in body["content_md"]
    assert body["question_count"] >= 3
    assert body["progress"]["status"] == "not_started"


def test_complete_unit_and_note(client):
    response = client.post(
        "/api/units/attention-01-softmax/complete",
        json={"confidence": 4, "note_md": "理解了温度"},
    )
    assert response.status_code == 200
    assert response.json()["progress"]["status"] == "done"

    note = client.put(
        "/api/units/attention-01-softmax/note",
        json={"note_md": "复习 softmax 稳定写法"},
    )
    assert note.status_code == 200
    assert note.json()["progress"]["note_md"] == "复习 softmax 稳定写法"

    unit = client.get("/api/units/attention-01-softmax").json()
    assert unit["progress"]["status"] == "done"
    assert unit["progress"]["confidence"] == 4


def test_questions(client):
    response = client.get("/api/questions?unit_id=attn-01-softmax")
    assert response.status_code == 200
    items = response.json()["items"]
    assert len(items) >= 3
    assert any(q["type"] == "oral" and q.get("follow_ups") for q in items)
