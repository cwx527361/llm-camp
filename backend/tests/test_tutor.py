import asyncio
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from app.services import llm


class _ModelsHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:  # noqa: N802
        body = json.dumps({"data": [{"id": "local-model"}]}).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: object) -> None:
        return


def test_local_endpoint_bypasses_system_proxy(monkeypatch):
    server = ThreadingHTTPServer(("127.0.0.1", 0), _ModelsHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        # Simulate a system proxy that does not answer for localhost, like the
        # macOS proxy configuration that caused httpx to receive 502 for LM Studio.
        monkeypatch.setenv("HTTP_PROXY", "http://127.0.0.1:9")
        monkeypatch.setenv("HTTPS_PROXY", "http://127.0.0.1:9")
        monkeypatch.setenv("ALL_PROXY", "http://127.0.0.1:9")
        monkeypatch.delenv("NO_PROXY", raising=False)
        monkeypatch.delenv("no_proxy", raising=False)
        url = f"http://127.0.0.1:{server.server_port}/v1"
        assert asyncio.run(llm.fetch_models(url)) == ["local-model"]
    finally:
        server.shutdown()
        server.server_close()


def test_local_url_detection_covers_private_networks():
    assert llm.is_local_url("http://localhost:1235/v1") is True
    assert llm.is_local_url("http://127.0.0.1:1234/v1") is True
    assert llm.is_local_url("http://192.168.1.20:1234/v1") is True
    assert llm.is_local_url("https://example.com/v1") is False


def test_status_offline_and_online(client, monkeypatch):
    async def offline(base_url, timeout=3.0):
        raise llm.LlmError("无法连接 LM Studio（本地模型服务未启动或端点不可达）")

    monkeypatch.setattr(llm, "fetch_models", offline)
    response = client.get("/api/tutor/status")
    assert response.status_code == 200
    body = response.json()
    assert body["connected"] is False
    assert body["models"] == []
    assert body["is_local"] is True
    assert "无法连接" in body["error"]
    assert body["rag_chunks"] > 0

    async def online(base_url, timeout=3.0):
        return ["qwen3-8b", "bge-m3"]

    monkeypatch.setattr(llm, "fetch_models", online)
    response = client.get("/api/tutor/status")
    body = response.json()
    assert body["connected"] is True
    assert body["models"] == ["qwen3-8b", "bge-m3"]
    assert body["selected_model"] == "qwen3-8b"

    client.put("/api/settings", json={"llm_base_url": "https://example.com/v1"})
    body = client.get("/api/tutor/status").json()
    assert body["is_local"] is False
    assert llm.is_local_url("http://localhost:1234/v1") is True
    assert llm.is_local_url("https://example.com/v1") is False


def test_rag_reindex_and_chat_stream_with_citations(client, monkeypatch):
    reindex = client.post("/api/rag/reindex")
    assert reindex.status_code == 200
    assert reindex.json()["chunks"] >= 10

    captured: list[list[dict[str, str]]] = []

    async def fake_stream(base_url, model, messages, temperature=0.3):
        captured.append(messages)
        for chunk in ["Softmax 数值稳定靠减去最大值", " [1]"]:
            yield chunk

    monkeypatch.setattr(llm, "stream_chat", fake_stream)
    response = client.post(
        "/api/tutor/chat",
        json={"message": "为什么 softmax 要减最大值？", "unit_id": "attn-01-softmax"},
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    text = response.text
    assert "event: session" in text
    assert "event: citations" in text
    assert '"/units/attention-01-softmax"' in text
    assert "event: delta" in text
    assert "event: done" in text
    assert captured and "【检索上下文】" in captured[0][0]["content"]
    assert "减去最大值" in captured[0][0]["content"]

    sessions = client.get("/api/tutor/sessions").json()
    assert sessions["total"] == 1
    session = sessions["items"][0]
    assert session["message_count"] == 2
    assert "softmax" in session["title"].lower() or "Softmax" in session["title"]

    detail = client.get(f"/api/tutor/sessions/{session['id']}").json()
    assert [message["role"] for message in detail["messages"]] == ["user", "assistant"]
    assistant = detail["messages"][1]
    assert "减去最大值" in assistant["content"]
    assert assistant["citations"]
    citation = assistant["citations"][0]
    assert {"source_type", "source_id", "title", "url", "anchor"} <= set(citation)
    assert citation["url"].startswith("/units/")

    # Follow-up in the same session keeps history and does not create a new session.
    captured.clear()
    follow_up = client.post(
        "/api/tutor/chat",
        json={"message": "那温度有什么影响？", "session_id": session["id"]},
    )
    assert follow_up.status_code == 200
    assert len(captured[0]) >= 2  # system + previous history + current question
    assert client.get("/api/tutor/sessions").json()["total"] == 1

    # No retrieval hit: answer with the honest fallback instead of calling the model.
    calls = len(captured)

    async def should_not_be_called(*args, **kwargs):
        yield "should not appear"

    monkeypatch.setattr(llm, "stream_chat", should_not_be_called)
    no_hit = client.post(
        "/api/tutor/chat", json={"message": "zzzzqqq quuxnorak"}
    )
    assert no_hit.status_code == 200
    assert "内容库中没有找到依据" in no_hit.text
    assert len(captured) == calls

    deleted = client.delete(f"/api/tutor/sessions/{session['id']}")
    assert deleted.status_code == 200
    assert client.get(f"/api/tutor/sessions/{session['id']}").status_code == 404


def test_structured_retry_then_generate_drafts_edit_accept_discard(client, monkeypatch):
    calls = {"count": 0}
    valid_single = {
        "type": "single",
        "stem_md": "变式题：减最大值主要是为了什么？",
        "options": ["减少参数", "防止 exp 溢出", "替代位置编码", "加快采样"],
        "answer": "B",
        "explanation_md": "减去最大值避免 exp 溢出。",
        "difficulty": 2,
        "tags": ["softmax", "ai"],
    }
    valid_cloze = {
        "type": "cloze",
        "stem_md": "softmax(z+c) = softmax({{1}})",
        "template": "softmax(z+c) = softmax({{1}})",
        "answers": ["z"],
        "explanation_md": "利用平移不变性。",
        "difficulty": 2,
        "tags": ["softmax", "ai"],
    }

    async def flaky_json(base_url, model, messages, schema=None, timeout=90.0):
        calls["count"] += 1
        if calls["count"] == 1:
            # invalid single question: missing options -> schema validation fails, retried once
            return {"questions": [{"type": "single", "stem_md": "bad", "difficulty": 2}]}
        return {"questions": [valid_single, valid_cloze]}

    monkeypatch.setattr(llm, "chat_json", flaky_json)
    response = client.post(
        "/api/tutor/generate-questions",
        json={"unit_id": "attn-01-softmax", "n": 2, "difficulty": 2},
    )
    assert response.status_code == 200
    assert calls["count"] == 2
    body = response.json()
    assert body["notice"] == "AI 生成 · 请核对"
    assert len(body["drafts"]) == 2
    first_id = body["drafts"][0]["id"]
    second_id = body["drafts"][1]["id"]

    drafts = client.get("/api/tutor/drafts?status=draft&unit_id=attn-01-softmax").json()
    assert drafts["total"] == 2

    edited_payload = dict(valid_single)
    edited_payload["stem_md"] = "编辑后的题干"
    edited = client.patch(
        f"/api/tutor/drafts/{first_id}", json={"payload": edited_payload}
    )
    assert edited.status_code == 200
    assert edited.json()["draft"]["payload"]["stem_md"] == "编辑后的题干"

    accepted = client.post(f"/api/tutor/drafts/{first_id}/accept")
    assert accepted.status_code == 200
    question_id = accepted.json()["question_id"]
    assert question_id.startswith("ai-")
    assert accepted.json()["draft"]["status"] == "accepted"
    accepted_again = client.post(f"/api/tutor/drafts/{first_id}/accept")
    assert accepted_again.json()["question_id"] == question_id

    questions = client.get("/api/questions?unit_id=attn-01-softmax").json()
    created = next(q for q in questions["items"] if q["id"] == question_id)
    assert created["status"] == "draft"
    assert created["stem_md"] == "编辑后的题干"
    assert created["source"]["kind"] == "ai_generated"
    assert len([q for q in questions["items"] if q["id"] == question_id]) == 1

    discarded = client.post(f"/api/tutor/drafts/{second_id}/discard")
    assert discarded.status_code == 200
    assert discarded.json()["draft"]["status"] == "discarded"
    assert client.get("/api/tutor/drafts?status=draft").json()["total"] == 0
    assert client.get("/api/tutor/drafts?status=discarded").json()["total"] == 1


def test_grade_oral_and_study_plan_accept_into_dashboard(client, monkeypatch):
    async def grade_json(base_url, model, messages, schema=None, timeout=90.0):
        return {
            "total_score": 3.5,
            "max_score": 5,
            "passed": True,
            "dimensions": [
                {"dimension": "准确性", "score": 4, "max_score": 5, "comment": "不错"},
                {"dimension": "完整性", "score": 3, "max_score": 5, "comment": "少了缩放"},
                {"dimension": "表达清晰度", "score": 4, "max_score": 5, "comment": "清晰"},
            ],
            "hit_points": ["减去最大值保证稳定"],
            "missing_points": ["没有讲为什么要除以 sqrt(d_k)"],
            "improved_answer": "更好的回答……",
            "follow_up_questions": ["为什么除以 sqrt(d_k)？"],
        }

    monkeypatch.setattr(llm, "chat_json", grade_json)
    graded = client.post(
        "/api/tutor/grade-oral",
        json={"question_id": "q-attn-01-004", "answer": "softmax 减最大值避免溢出"},
    )
    assert graded.status_code == 200
    body = graded.json()
    assert body["total_score"] == 3.5
    assert len(body["dimensions"]) == 3
    assert body["notice"] == "AI 生成 · 请核对"
    assert client.post(
        "/api/tutor/grade-oral",
        json={"question_id": "q-attn-01-001", "answer": "x"},
    ).status_code == 400

    async def plan_json(base_url, model, messages, schema=None, timeout=90.0):
        return {
            "summary": "先复习 softmax，再练口述",
            "total_minutes": 20,
            "tasks": [
                {"title": "复习到期卡片", "description": "3 张", "minutes": 10, "type": "review"},
                {"title": "口述 softmax", "description": "60 秒", "minutes": 10, "type": "oral"},
            ],
        }

    monkeypatch.setattr(llm, "chat_json", plan_json)
    plan = client.post("/api/tutor/study-plan")
    assert plan.status_code == 200
    plan_body = plan.json()
    assert plan_body["total_minutes"] == 20
    assert len(plan_body["tasks"]) == 2
    assert plan_body["snapshot"]["date"] == plan_body["date"]

    accepted = client.post(
        "/api/tutor/study-plan/accept",
        json={"date": plan_body["date"], "tasks": plan_body["tasks"]},
    )
    assert accepted.status_code == 200
    tasks = accepted.json()["tasks"]
    assert len(tasks) == 2

    dashboard = client.get("/api/dashboard").json()
    today_tasks = dashboard["today"]["tutor_tasks"]
    assert {task["title"] for task in today_tasks} == {"复习到期卡片", "口述 softmax"}

    toggled = client.patch(f"/api/tutor/tasks/{tasks[0]['id']}", json={"done": True})
    assert toggled.status_code == 200
    assert toggled.json()["done"] is True
    dashboard = client.get("/api/dashboard").json()
    assert dashboard["today"]["tutor_tasks"][0]["done"] is True

    too_long = client.post(
        "/api/tutor/study-plan/accept",
        json={
            "date": plan_body["date"],
            "tasks": [{"title": "太长", "minutes": 25}],
        },
    )
    assert too_long.status_code == 400


def test_llm_unavailable_returns_503(client, monkeypatch):
    async def fail_json(base_url, model, messages, schema=None, timeout=90.0):
        raise llm.LlmError("无法连接 LM Studio（本地模型服务未启动或端点不可达）")

    monkeypatch.setattr(llm, "chat_json", fail_json)
    response = client.post(
        "/api/tutor/generate-questions",
        json={"unit_id": "attn-01-softmax", "n": 1, "difficulty": 2},
    )
    assert response.status_code == 503
    assert "无法连接 LM Studio" in response.json()["detail"]
    assert client.post("/api/tutor/study-plan").status_code == 503


def _sse_events(text: str) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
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


class _StreamHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:  # noqa: N802
        body = json.dumps({"data": [{"id": "local-model"}]}).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:  # noqa: N802
        length = int(self.headers.get("Content-Length", "0"))
        self.rfile.read(length)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        deltas = [
            {"reasoning_content": "先分析"},
            {"reasoning": "，再检查。"},
            {
                "tool_calls": [
                    {
                        "index": 0,
                        "id": "call_1",
                        "type": "function",
                        "function": {"name": "search_notes", "arguments": '{"query":'},
                    }
                ]
            },
            {"tool_calls": [{"index": 0, "function": {"arguments": '"softmax"}'}}]},
            {"content": "最终"},
            {"content": "答案"},
        ]
        for delta in deltas:
            payload = {"choices": [{"delta": delta}]}
            self.wfile.write(f"data: {json.dumps(payload)}\n\n".encode())
        self.wfile.write(b"data: [DONE]\n\n")
        self.wfile.flush()

    def log_message(self, format: str, *args: object) -> None:
        return


def test_stream_chat_normalizes_reasoning_and_tool_calls():
    server = ThreadingHTTPServer(("127.0.0.1", 0), _StreamHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        url = f"http://127.0.0.1:{server.server_port}/v1"

        async def collect():
            return [
                chunk
                async for chunk in llm.stream_chat(
                    url, "auto", [{"role": "user", "content": "hi"}]
                )
            ]

        chunks = asyncio.run(collect())
        assert all(isinstance(chunk, llm.LlmStreamChunk) for chunk in chunks)
        reasoning = "".join(
            chunk.text for chunk in chunks if chunk.kind == "reasoning"
        )
        content = "".join(chunk.text for chunk in chunks if chunk.kind == "content")
        tools = [chunk for chunk in chunks if chunk.kind == "tool_call"]
        assert reasoning == "先分析，再检查。"
        assert content == "最终答案"
        assert tools[0].tool_index == 0
        assert tools[0].tool_id == "call_1"
        assert tools[0].tool_name == "search_notes"
        assert "".join(chunk.tool_arguments_delta for chunk in tools) == '{"query":"softmax"}'
    finally:
        server.shutdown()
        server.server_close()


def test_think_tag_splitter_handles_chunk_boundaries():
    splitter = llm._ThinkTagSplitter()
    pieces = []
    for part in ["开头 <thi", "nk>先想", "</think>答", "案 <reasoning>再", "想</reasoning>"]:
        pieces.extend(splitter.feed(part))
    pieces.extend(splitter.flush())
    content = "".join(text for kind, text in pieces if kind == "content")
    reasoning = "".join(text for kind, text in pieces if kind == "reasoning")
    assert content == "开头 答案 "
    assert reasoning == "先想再想"


def test_tutor_chat_streams_and_persists_reasoning_and_tool_calls(client, monkeypatch):
    captured: list[list[dict[str, str]]] = []

    async def fake_stream(base_url, model, messages, temperature=0.3):
        captured.append(messages)
        yield llm.LlmStreamChunk(kind="reasoning", text="先分析题目。")
        yield llm.LlmStreamChunk(kind="reasoning", text="再看检索证据。")
        yield llm.LlmStreamChunk(
            kind="tool_call",
            tool_index=0,
            tool_id="call_1",
            tool_name="search_notes",
            tool_arguments_delta='{"query":',
        )
        yield llm.LlmStreamChunk(
            kind="tool_call",
            tool_index=0,
            tool_id="call_1",
            tool_name="search_notes",
            tool_arguments_delta='"softmax"}',
        )
        yield llm.LlmStreamChunk(
            kind="tool_call",
            tool_index=1,
            tool_id="call_2",
            tool_name="read_unit",
            tool_arguments_delta='{"unit":"attn-01-softmax"}',
        )
        yield llm.LlmStreamChunk(kind="content", text="最终答案 [1]")

    monkeypatch.setattr(llm, "stream_chat", fake_stream)
    response = client.post(
        "/api/tutor/chat",
        json={"message": "为什么 softmax 要减最大值？", "unit_id": "attn-01-softmax"},
    )
    assert response.status_code == 200
    events = _sse_events(response.text)
    names = [name for name, _ in events]
    assert names[:2] == ["session", "citations"]
    assert "reasoning" in names
    assert "tool_call" in names
    assert "delta" in names
    assert names[-1] == "done"

    reasoning = "".join(data["text"] for name, data in events if name == "reasoning")
    assert reasoning == "先分析题目。再看检索证据。"
    tool_snapshots = [data for name, data in events if name == "tool_call"]
    assert tool_snapshots[-2] == {
        "index": 0,
        "id": "call_1",
        "name": "search_notes",
        "arguments": '{"query":"softmax"}',
    }
    assert tool_snapshots[-1]["name"] == "read_unit"
    done = dict(events)["done"]
    assert done["reasoning"] == reasoning
    assert done["tool_calls"] == [
        {"id": "call_1", "name": "search_notes", "arguments": '{"query":"softmax"}'},
        {"id": "call_2", "name": "read_unit", "arguments": '{"unit":"attn-01-softmax"}'},
    ]

    session_id = dict(events)["session"]["session_id"]
    detail = client.get(f"/api/tutor/sessions/{session_id}").json()
    assistant = detail["messages"][1]
    assert assistant["reasoning"] == reasoning
    assert assistant["tool_calls"] == done["tool_calls"]
    assert assistant["content"] == "最终答案 [1]"

    # A follow-up keeps only final answer content in the model history.
    captured.clear()
    follow_up = client.post(
        "/api/tutor/chat",
        json={"message": "那温度呢？", "session_id": session_id},
    )
    assert follow_up.status_code == 200
    assert captured
    history_contents = [message["content"] for message in captured[0]]
    assert "先分析题目。再看检索证据。" not in history_contents
    assert any("最终答案 [1]" in content for content in history_contents)
    assert all(set(message) == {"role", "content"} for message in captured[0])
