import base64
import io

from docx import Document

from app.services import llm, web_search


def _resume_text() -> str:
    return (
        "张三 · 高级后端工程师\n"
        "5 年知识工程与 RAG 平台经验。\n"
        "项目：企业知识库问答平台，使用 Python/FastAPI 构建检索服务，"
        "引入 RAG 与 MCP 工具调用，将回答引用命中率从 62% 提升到 88%，延迟降低 35%。\n"
        "技能：Python、FastAPI、SQLAlchemy、RAG、Agent、MCP、系统设计。"
    )


def test_resume_text_and_file_uploads(client):
    text_response = client.post(
        "/api/resumes/text", json={"title": "我的简历", "text": _resume_text()}
    )
    assert text_response.status_code == 201, text_response.text
    resume = text_response.json()
    resume_id = resume["id"]
    assert resume["title"] == "我的简历"
    assert resume["text_chars"] >= 20
    assert resume["has_diagnosis"] is False
    assert "RAG" in resume["text_md"]

    listed = client.get("/api/resumes").json()
    assert listed["total"] == 1
    assert listed["items"][0]["id"] == resume_id

    detail = client.get(f"/api/resumes/{resume_id}")
    assert detail.status_code == 200
    assert detail.json()["text_md"] == resume["text_md"]

    # Markdown 文件上传（base64 JSON）
    md_bytes = _resume_text().encode("utf-8")
    upload = client.post(
        "/api/resumes",
        json={
            "filename": "resume.md",
            "content_base64": base64.b64encode(md_bytes).decode("ascii"),
        },
    )
    assert upload.status_code == 201
    assert upload.json()["filename"] == "resume.md"
    assert upload.json()["content_type"] == "text/markdown"

    # DOCX 上传解析
    document = Document()
    document.add_paragraph("李四 · Agent 工程师")
    document.add_paragraph("负责客服 Agent 平台，使用 ReAct Loop、MCP 工具与 A2A 协作。")
    buffer = io.BytesIO()
    document.save(buffer)
    docx_upload = client.post(
        "/api/resumes",
        json={
            "filename": "resume.docx",
            "content_base64": base64.b64encode(buffer.getvalue()).decode("ascii"),
        },
    )
    assert docx_upload.status_code == 201
    assert "客服 Agent 平台" in docx_upload.json()["text_md"]

    assert client.post(
        "/api/resumes",
        json={"filename": "resume.doc", "content_base64": base64.b64encode(b"abc").decode()},
    ).status_code == 422
    assert client.post(
        "/api/resumes",
        json={"filename": "resume.pdf", "content_base64": "not-valid-base64***"},
    ).status_code == 422
    assert client.post("/api/resumes/text", json={"text": "太短"}).status_code == 422

    deleted = client.delete(f"/api/resumes/{resume_id}")
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True
    assert client.get(f"/api/resumes/{resume_id}").status_code == 404
    assert client.get("/api/resumes").json()["total"] == 2


def test_diagnosis_plan_ai_examiner_and_report(client, monkeypatch):
    resume = client.post(
        "/api/resumes/text", json={"title": "测试简历", "text": _resume_text()}
    ).json()
    resume_id = resume["id"]

    llm_responses: list[dict] = [
        {
            "overall_score": 82,
            "summary": "简历项目与目标岗位匹配良好，但部分成果缺少可验证细节。",
            "sections": [
                {"dimension": "岗位匹配", "score": 86, "comment": "RAG/Agent 经验与 JD 高度相关。"},
                {"dimension": "量化成果", "score": 75, "comment": "有指标，但缺少评测口径。"},
            ],
            "strengths": ["项目链路完整", "有明确的业务指标"],
            "risks": ["部分指标缺少评测方法与数据口径"],
            "missing_keywords": ["MCP 权限边界", "A2A"],
            "rewrite_suggestions": [
                {
                    "original": "将回答引用命中率提升到 88%",
                    "rewrite": (
                        "基于 200 条固定评测集将引用命中率从 62% 提升到 88%"
                        "（评测口径：...）"
                    ),
                    "why": "补充数据口径，避免面试官无法验证。",
                }
            ],
            "next_actions": ["补充 MCP 权限与审计说明", "量化 RAG 评测集规模"],
        },
        {
            "match_analysis": {
                "summary": "候选人的 RAG 经验与岗位匹配，需验证系统设计与表达能力。",
                "strengths": ["RAG 检索链路", "Python/FastAPI 工程能力"],
                "gaps": ["MCP 安全边界", "A2A 协作经验"],
                "fit_score": 78,
            },
            "interview_strategy": "先深挖简历项目，再考察 MCP 与系统设计。",
            "questions": [
                {
                    "category": "resume_project",
                    "question": "请介绍你做的 RAG 项目，并说明检索链路的关键取舍。",
                    "why_ask": "验证简历项目真实性与技术深度。",
                    "reference_points": ["切块与召回", "引用与拒答", "离线评测口径"],
                    "follow_up_hint": "追问失败样例与改进。",
                    "source_refs": ["resume"],
                    "difficulty": 4,
                },
                {
                    "category": "technical",
                    "question": "MCP 中 tools、resources、prompts 的区别是什么？如何控制工具权限？",
                    "why_ask": "JD 要求 MCP 与 Agent 工具接入经验。",
                    "reference_points": [
                        "tools 可执行", "resources 提供上下文", "白名单与人工审批",
                    ],
                    "follow_up_hint": "追问工具投毒与审计。",
                    "source_refs": ["https://example.com/mcp-notes", "jd"],
                    "difficulty": 4,
                },
                {
                    "category": "extra",
                    "question": "请讲一次你在项目中推动跨团队协作、处理分歧的经历。",
                    "why_ask": "",
                    "reference_points": ["冲突处理", "复盘"],
                    "follow_up_hint": "",
                    "source_refs": [],
                    "difficulty": 2,
                },
            ],
        },
        {
            "score": 70,
            "dimensions": {"准确性": 70, "结构": 75, "深度": 65, "表达": 70},
            "strengths": ["结构清晰", "能说明检索流程"],
            "improvements": ["缺少量化指标与失败样例"],
            "follow_up_question": "你能具体说明如何评估检索质量吗？",
            "next_advice": "下一轮把指标与评测集说清楚。",
        },
        {
            "score": 80,
            "dimensions": {"准确性": 82, "结构": 80, "深度": 78, "表达": 80},
            "strengths": ["能给出评测指标"],
            "improvements": ["可以补充指标定义"],
            "follow_up_question": "",
            "next_advice": "继续下一题。",
        },
        {
            "score": 90,
            "dimensions": {"准确性": 90, "结构": 90, "深度": 88, "表达": 92},
            "strengths": ["边界与权限说明完整"],
            "improvements": ["补充实际故障案例会更完整"],
            "follow_up_question": "",
            "next_advice": "表现不错。",
        },
        {
            "score": 90,
            "dimensions": {"准确性": 90, "结构": 90, "深度": 90, "表达": 90},
            "strengths": ["协作与复盘表达清晰"],
            "improvements": ["可以补充更多结果数据"],
            "follow_up_question": "",
            "next_advice": "本场问答完成。",
        },
    ]
    llm_calls: list[dict] = []

    async def fake_chat_json(base_url, model, messages, schema=None, timeout=90.0):
        llm_calls.append(
            {
                "base_url": base_url,
                "model": model,
                "messages": messages,
                "schema": schema,
            }
        )
        return llm_responses.pop(0)

    search_calls: list[dict] = []

    async def fake_search_web(queries, max_results_per_query=5, timeout=12.0):
        search_calls.append({"queries": list(queries), "timeout": timeout})
        return {
            "queries": [
                {
                    "query": query,
                    "results": [
                        {
                            "title": "Agent 工程师面试面经",
                            "url": "https://example.com/interview-notes",
                            "snippet": "常见问题：RAG 评测、MCP 权限、A2A 任务委派。",
                        }
                    ],
                    "error": None,
                }
                for query in queries
            ],
            "results": [
                {
                    "title": "Agent 工程师面试面经",
                    "url": "https://example.com/interview-notes",
                    "snippet": "常见问题：RAG 评测、MCP 权限、A2A 任务委派。",
                    "query": queries[0] if queries else "",
                }
            ],
            "errors": [],
        }

    monkeypatch.setattr(llm, "chat_json", fake_chat_json)
    monkeypatch.setattr(web_search, "search_web", fake_search_web)

    # 简历诊断
    diagnosis_response = client.post(
        f"/api/resumes/{resume_id}/diagnose",
        json={
            "company": "示例科技",
            "role": "Agent 工程师",
            "jd": "负责 RAG、MCP 工具接入与 Agent 平台建设。",
        },
    )
    assert diagnosis_response.status_code == 200, diagnosis_response.text
    diagnosis = diagnosis_response.json()
    assert diagnosis["model"]
    assert diagnosis["resume"]["diagnosis"]["overall_score"] == 82
    assert diagnosis["resume"]["has_diagnosis"] is True
    assert diagnosis["resume"]["diagnosis"]["missing_keywords"] == ["MCP 权限边界", "A2A"]
    # 再次读取简历能看到持久化诊断
    stored = client.get(f"/api/resumes/{resume_id}").json()
    assert stored["diagnosis"]["sections"][0]["dimension"] == "岗位匹配"
    assert llm_calls[0]["schema"] is not None

    # 生成面试计划：包含联网搜索 + 简历/JD/搜索线索输入
    plan_response = client.post(
        "/api/ai-interviews/plan",
        json={
            "resume_id": resume_id,
            "company": "示例科技",
            "role": "Agent 工程师",
            "jd": "负责 RAG、MCP 工具接入与 Agent 平台建设。",
            "question_count": 3,
            "search_web": True,
        },
    )
    assert plan_response.status_code == 200, plan_response.text
    plan = plan_response.json()
    assert plan["id"]
    assert plan["company"] == "示例科技"
    assert plan["role"] == "Agent 工程师"
    assert len(plan["questions"]) == 3
    assert plan["questions"][0]["id"] == "q1"
    assert plan["questions"][0]["category"] == "resume_project"
    assert plan["questions"][1]["question"].startswith("MCP 中 tools")
    assert plan["questions"][2]["question"].startswith("请讲一次你在项目中推动跨团队协作")
    assert plan["match_analysis"]["fit_score"] == 78
    assert plan["match_analysis"]["interview_strategy"]
    assert plan["search_results"]["results"][0]["url"] == "https://example.com/interview-notes"
    assert search_calls
    first_queries = " ".join(search_calls[0]["queries"])
    assert "示例科技" in first_queries and "Agent 工程师" in first_queries
    plan_prompt = "\n".join(message["content"] for message in llm_calls[1]["messages"])
    assert "企业知识库问答平台" in plan_prompt
    assert "https://example.com/interview-notes" in plan_prompt
    assert "RAG、MCP" in plan_prompt

    # 开始 AI 面试
    started = client.post("/api/ai-interviews", json={"plan_id": plan["id"]})
    assert started.status_code == 201, started.text
    run = started.json()
    run_id = run["id"]
    assert run["status"] == "in_progress"
    assert run["pending_question"]["kind"] == "main"
    assert run["pending_question"]["main_index"] == 0
    assert run["pending_question"]["prompt"] == plan["questions"][0]["question"]
    assert "reference_points" not in run["pending_question"]

    # 第一轮回答 → AI 评分并给出一条追问
    first = client.post(
        f"/api/ai-interviews/{run_id}/answers",
        json={"answer": "我用 Python/FastAPI 实现了检索链路，包含切块、召回和引用。"},
    )
    assert first.status_code == 200, first.text
    state1 = first.json()
    assert state1["pending_question"]["kind"] == "follow_up"
    assert state1["pending_question"]["main_index"] == 0
    assert state1["pending_question"]["prompt"] == "你能具体说明如何评估检索质量吗？"
    assert state1["last_evaluation"]["score"] == 70
    assert state1["turns_count"] == 1

    # 回答追问 → 进入第二道主问题
    second = client.post(
        f"/api/ai-interviews/{run_id}/answers",
        json={"answer": "我们构建了 200 条固定评测集，统计引用命中率和无依据拒答率。"},
    )
    assert second.status_code == 200
    state2 = second.json()
    assert state2["pending_question"]["kind"] == "main"
    assert state2["pending_question"]["main_index"] == 1
    assert state2["pending_question"]["prompt"] == plan["questions"][1]["question"]
    assert state2["last_evaluation"]["score"] == 80
    assert state2["turns_count"] == 2

    # 第二道主问题回答后进入第三道主问题
    third = client.post(
        f"/api/ai-interviews/{run_id}/answers",
        json={
            "answer": (
                "tools 是可执行工具，resources 提供上下文，prompts 是提示模板；"
                "我们按白名单与人工审批控制权限。"
            )
        },
    )
    assert third.status_code == 200
    state3 = third.json()
    assert state3["pending_question"]["kind"] == "main"
    assert state3["pending_question"]["main_index"] == 2
    assert state3["pending_question"]["prompt"] == plan["questions"][2]["question"]
    assert state3["last_evaluation"]["score"] == 90
    assert state3["turns_count"] == 3

    # 第三道主问题回答后自动完成
    fourth = client.post(
        f"/api/ai-interviews/{run_id}/answers",
        json={"answer": "我组织了跨团队评审，记录分歧并拆解风险，最终按周复盘推动了协作。"},
    )
    assert fourth.status_code == 200
    final_state = fourth.json()
    assert final_state["status"] == "completed"
    assert final_state["pending_question"] is None
    assert final_state["total_score"] == 82.5
    assert final_state["completed_at"] is not None
    assert len(llm_calls) == 6

    # 已完成后的重复回答应被拒绝
    after = client.post(
        f"/api/ai-interviews/{run_id}/answers", json={"answer": "还想再答一次"}
    )
    assert after.status_code == 409
    assert client.get(f"/api/ai-interviews/{run_id}").json()["status"] == "completed"

    report = client.get(f"/api/ai-interviews/{run_id}/report")
    assert report.status_code == 200
    report_body = report.json()
    assert report_body["total_score"] == 82.5
    assert report_body["total_questions"] == 3
    assert report_body["answered_count"] == 4
    assert len(report_body["turns"]) == 4
    dims = {item["dimension"]: item["score"] for item in report_body["dimensions"]}
    assert dims["准确性"] == 83.0
    assert "结构清晰" in report_body["strengths"]
    assert "缺少量化指标与失败样例" in report_body["improvements"]
    markdown = client.get(f"/api/ai-interviews/{run_id}/report.md")
    assert markdown.status_code == 200
    assert "AI 模拟面试报告" in markdown.text
    assert "考官追问" in markdown.text
    assert "逐轮问答" in markdown.text

    # 计划不存在 / 岗位为空 / 会话不存在
    assert client.post("/api/ai-interviews", json={"plan_id": "no-plan"}).status_code == 404
    assert client.post(
        "/api/ai-interviews/plan", json={"resume_id": resume_id, "role": " "}
    ).status_code == 422
    assert client.get("/api/ai-interviews/no-run").status_code == 404

    # 放弃会话
    second_run = client.post("/api/ai-interviews", json={"plan_id": plan["id"]}).json()
    abandoned = client.post(f"/api/ai-interviews/{second_run['id']}/abandon")
    assert abandoned.status_code == 200
    assert abandoned.json()["status"] == "abandoned"
    assert client.get(f"/api/ai-interviews/{second_run['id']}/report").status_code == 409


def test_ai_failure_and_web_search_error_are_reported(client, monkeypatch):
    resume = client.post(
        "/api/resumes/text", json={"title": "简历", "text": _resume_text()}
    ).json()

    async def failing_chat_json(*args, **kwargs):
        raise llm.LlmError("无法连接 LM Studio（本地模型服务未启动或端点不可达）")

    monkeypatch.setattr(llm, "chat_json", failing_chat_json)
    response = client.post(
        f"/api/resumes/{resume['id']}/diagnose",
        json={"company": "示例", "role": "Agent 工程师", "jd": ""},
    )
    assert response.status_code == 502
    assert "无法连接 LM Studio" in response.json()["detail"]

    async def failing_search(queries, max_results_per_query=5, timeout=12.0):
        return {
            "queries": [
                {"query": query, "results": [], "error": "联网搜索失败：timeout"}
                for query in queries
            ],
            "results": [],
            "errors": ["联网搜索失败：timeout"],
        }

    async def plan_chat_json(base_url, model, messages, schema=None, timeout=90.0):
        return {
            "match_analysis": {"summary": "s", "strengths": [], "gaps": [], "fit_score": 60},
            "interview_strategy": "s",
            "questions": [
                {
                    "category": "technical",
                    "question": "请说明 RAG 的检索与拒答。",
                    "why_ask": "验证基础。",
                    "reference_points": ["检索", "拒答"],
                    "follow_up_hint": "",
                    "source_refs": ["resume"],
                    "difficulty": 3,
                }
            ],
        }

    monkeypatch.setattr(llm, "chat_json", plan_chat_json)
    monkeypatch.setattr(web_search, "search_web", failing_search)
    plan = client.post(
        "/api/ai-interviews/plan",
        json={
            "resume_id": resume["id"],
            "company": "示例",
            "role": "Agent 工程师",
            "jd": "RAG",
            "question_count": 3,
        },
    )
    assert plan.status_code == 200
    body = plan.json()
    assert body["questions"]
    assert body["search_results"]["errors"] == ["联网搜索失败：timeout"]
    assert len(body["questions"]) == 1
