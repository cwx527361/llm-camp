import json

from app.services import llm


def _events(text: str) -> list[tuple[str, dict]]:
    events = []
    for block in text.strip().split("\n\n"):
        event = None
        data = None
        for line in block.splitlines():
            if line.startswith("event:"):
                event = line[6:].strip()
            elif line.startswith("data:"):
                data = line[5:].strip()
        if event and data:
            events.append((event, json.loads(data)))
    return events


def test_companion_explain_sections_followup_and_restore(client, monkeypatch):
    captured: list[list[dict[str, str]]] = []

    async def fake_stream(base_url, model, messages, temperature=0.3):
        captured.append(messages)
        for chunk in ["陪学讲解", " [1]"]:
            yield chunk

    monkeypatch.setattr(llm, "stream_chat", fake_stream)

    first = client.post(
        "/api/tutor/companion/chat",
        json={"unit_id": "attn-01-softmax", "intent": "explain"},
    )
    assert first.status_code == 200
    assert first.headers["content-type"].startswith("text/event-stream")
    events = _events(first.text)
    names = [name for name, _ in events]
    assert names[:2] == ["session", "citations"]
    assert "delta" in names and names[-1] == "done"
    session_data = dict(events)["session"]
    citations = dict(events)["citations"]["citations"]
    session_id = session_data["session_id"]
    assert citations
    assert all(item["url"] == "/units/attention-01-softmax" for item in citations)
    assert any(item["anchor"] == "数学推导" for item in citations)

    assert len(captured) == 1
    system = captured[0][0]["content"]
    user = captured[0][-1]["content"]
    assert "AI 陪学老师" in system
    assert "Softmax 与注意力分数" in system
    assert "【本章检索上下文】" in system
    assert "数学推导" in system
    assert "通览本单元" in user
    assert len(system) < 14000

    # Companion session is persisted with mode=companion and can be filtered.
    listed = client.get("/api/tutor/sessions?mode=companion&unit_id=attn-01-softmax").json()
    assert listed["total"] == 1
    assert listed["items"][0]["id"] == session_id
    assert listed["items"][0]["title"].startswith("陪学 · Softmax")
    assert client.get("/api/tutor/sessions?mode=chat").json()["total"] == 0

    # Section-scoped explanation focuses on that section's chunk.
    section = client.post(
        "/api/tutor/companion/chat",
        json={
            "unit_id": "attn-01-softmax",
            "intent": "explain",
            "section": "数学推导",
            "session_id": session_id,
        },
    )
    assert section.status_code == 200
    section_events = _events(section.text)
    section_citations = dict(section_events)["citations"]["citations"]
    assert section_citations
    assert {item["anchor"] for item in section_citations} == {"数学推导"}
    system = captured[-1][0]["content"]
    user = captured[-1][-1]["content"]
    assert "当前聚焦：「数学推导」这一节" in system
    assert "「数学推导」这一节" in user

    # Follow-up chat keeps history and the same session.
    followup = client.post(
        "/api/tutor/companion/chat",
        json={
            "unit_id": "attn-01-softmax",
            "intent": "chat",
            "section": "数学推导",
            "message": "为什么要除以 sqrt(d_k)？",
            "session_id": session_id,
        },
    )
    assert followup.status_code == 200
    followup_events = _events(followup.text)
    assert followup_events[-1][0] == "done"
    assert len(captured[-1]) >= 6  # system + previous history + current question
    assert captured[-1][-1]["content"] == "为什么要除以 sqrt(d_k)？"
    assert "当前聚焦：「数学推导」这一节" in captured[-1][0]["content"]

    detail = client.get(f"/api/tutor/sessions/{session_id}").json()
    assert len(detail["messages"]) == 6
    assert [m["role"] for m in detail["messages"][:2]] == ["user", "assistant"]
    assert detail["messages"][0]["content"] == "请带我通览这一章"
    assert detail["messages"][2]["content"] == "请讲解「数学推导」"
    assert detail["messages"][-2]["content"] == "为什么要除以 sqrt(d_k)？"
    assert all(m["citations"] for m in detail["messages"] if m["role"] == "assistant")

    # Validation errors.
    assert (
        client.post(
            "/api/tutor/companion/chat",
            json={"unit_id": "attn-01-softmax", "intent": "explain", "section": "不存在"},
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/tutor/companion/chat",
            json={"unit_id": "attn-01-softmax", "intent": "chat"},
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/tutor/companion/chat",
            json={
                "unit_id": "norm-01-rmsnorm",
                "intent": "explain",
                "session_id": session_id,
            },
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/tutor/companion/chat",
            json={"unit_id": "missing-unit", "intent": "explain"},
        ).status_code
        == 404
    )


def test_companion_chat_falls_back_to_unit_context_and_streams_friendly_error(
    client, monkeypatch
):
    captured: list[list[dict[str, str]]] = []

    async def fake_stream(base_url, model, messages, temperature=0.3):
        captured.append(messages)
        yield "先看本章要点 [1]"

    monkeypatch.setattr(llm, "stream_chat", fake_stream)
    response = client.post(
        "/api/tutor/companion/chat",
        json={
            "unit_id": "attn-01-softmax",
            "intent": "chat",
            "message": "zzzzqqq 无意义的量子色动力学",
        },
    )
    assert response.status_code == 200
    assert "event: done" in response.text
    system = captured[0][0]["content"]
    assert "【本章检索上下文】" in system
    assert "Softmax" in system  # overview fallback included the chapter's own chunks

    async def failing_stream(base_url, model, messages, temperature=0.3):
        raise llm.LlmError("无法连接 LM Studio（本地模型服务未启动或端点不可达）")
        yield ""  # pragma: no cover - makes this an async generator

    monkeypatch.setattr(llm, "stream_chat", failing_stream)
    failed = client.post(
        "/api/tutor/companion/chat",
        json={"unit_id": "attn-01-softmax", "intent": "explain"},
    )
    assert failed.status_code == 200
    events = _events(failed.text)
    assert events[-1][0] == "error"
    assert "本章阅读与随堂测验不受影响" in events[-1][1]["message"]


def test_chat_sessions_are_separate_from_companion_sessions(client, monkeypatch):
    async def fake_stream(base_url, model, messages, temperature=0.3):
        yield "回答"

    monkeypatch.setattr(llm, "stream_chat", fake_stream)
    chat = client.post("/api/tutor/chat", json={"message": "为什么 softmax 要减最大值？"})
    assert chat.status_code == 200
    companion = client.post(
        "/api/tutor/companion/chat",
        json={"unit_id": "attn-01-softmax", "intent": "explain"},
    )
    assert companion.status_code == 200
    assert client.get("/api/tutor/sessions").json()["total"] == 2
    assert client.get("/api/tutor/sessions?mode=chat").json()["total"] == 1
    companion_items = client.get(
        "/api/tutor/sessions?mode=companion&unit_id=attn-01-softmax"
    ).json()["items"]
    assert len(companion_items) == 1
    assert companion_items[0]["mode"] == "companion"


def test_companion_streams_and_persists_reasoning_and_tool_calls(client, monkeypatch):
    async def fake_stream(base_url, model, messages, temperature=0.3):
        yield llm.LlmStreamChunk(kind="reasoning", text="先回顾本章。")
        yield llm.LlmStreamChunk(
            kind="tool_call",
            tool_index=0,
            tool_id="call_c1",
            tool_name="lookup_unit",
            tool_arguments_delta='{"section":"数学推导"}',
        )
        yield llm.LlmStreamChunk(kind="content", text="陪学讲解 [1]")

    monkeypatch.setattr(llm, "stream_chat", fake_stream)
    response = client.post(
        "/api/tutor/companion/chat",
        json={"unit_id": "attn-01-softmax", "intent": "explain"},
    )
    assert response.status_code == 200
    events = _events(response.text)
    names = [name for name, _ in events]
    assert "reasoning" in names
    assert "tool_call" in names
    done = dict(events)["done"]
    assert done["reasoning"] == "先回顾本章。"
    assert done["tool_calls"] == [
        {
            "id": "call_c1",
            "name": "lookup_unit",
            "arguments": '{"section":"数学推导"}',
        }
    ]
    session_id = dict(events)["session"]["session_id"]
    detail = client.get(f"/api/tutor/sessions/{session_id}").json()
    assistant = detail["messages"][1]
    assert assistant["reasoning"] == "先回顾本章。"
    assert assistant["tool_calls"] == done["tool_calls"]
