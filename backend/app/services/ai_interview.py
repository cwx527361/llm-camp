"""AI interviewer: resume diagnosis, personalized plan and LLM examiner loop."""

from __future__ import annotations

import uuid
from typing import Any

from pydantic import BaseModel, Field, ValidationError
from sqlalchemy.orm import Session

from app.api.serializers import iso
from app.core.config import Settings
from app.db.models import (
    AiInterviewPlan,
    AiInterviewRun,
    ResumeProfile,
    utcnow,
)
from app.services import llm, web_search


class AiInterviewError(ValueError):
    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


class DiagnosisSection(BaseModel):
    dimension: str = Field(min_length=1)
    score: int = Field(ge=0, le=100)
    comment: str = ""


class RewriteSuggestion(BaseModel):
    original: str = ""
    rewrite: str = ""
    why: str = ""


class ResumeDiagnosis(BaseModel):
    overall_score: int = Field(ge=0, le=100)
    summary: str = Field(min_length=1)
    sections: list[DiagnosisSection] = Field(min_length=1)
    strengths: list[str] = Field(default_factory=list)
    risks: list[str] = Field(default_factory=list)
    missing_keywords: list[str] = Field(default_factory=list)
    rewrite_suggestions: list[RewriteSuggestion] = Field(default_factory=list)
    next_actions: list[str] = Field(default_factory=list)


class MatchAnalysis(BaseModel):
    summary: str = ""
    strengths: list[str] = Field(default_factory=list)
    gaps: list[str] = Field(default_factory=list)
    fit_score: int = Field(default=60, ge=0, le=100)


class GeneratedQuestion(BaseModel):
    category: str = "general"
    question: str = Field(min_length=1)
    why_ask: str = ""
    reference_points: list[str] = Field(default_factory=list)
    follow_up_hint: str = ""
    source_refs: list[str] = Field(default_factory=list)
    difficulty: int = Field(default=3, ge=1, le=5)


class GeneratedPlan(BaseModel):
    match_analysis: MatchAnalysis = Field(default_factory=MatchAnalysis)
    interview_strategy: str = ""
    questions: list[GeneratedQuestion] = Field(min_length=1)


class AiEvaluation(BaseModel):
    score: int = Field(ge=0, le=100)
    dimensions: dict[str, int] = Field(default_factory=dict)
    strengths: list[str] = Field(default_factory=list)
    improvements: list[str] = Field(default_factory=list)
    follow_up_question: str = ""
    next_advice: str = ""


DIAGNOSIS_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "overall_score": {"type": "integer"},
        "summary": {"type": "string"},
        "sections": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "dimension": {"type": "string"},
                    "score": {"type": "integer"},
                    "comment": {"type": "string"},
                },
                "required": ["dimension", "score", "comment"],
            },
        },
        "strengths": {"type": "array", "items": {"type": "string"}},
        "risks": {"type": "array", "items": {"type": "string"}},
        "missing_keywords": {"type": "array", "items": {"type": "string"}},
        "rewrite_suggestions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "original": {"type": "string"},
                    "rewrite": {"type": "string"},
                    "why": {"type": "string"},
                },
                "required": ["original", "rewrite", "why"],
            },
        },
        "next_actions": {"type": "array", "items": {"type": "string"}},
    },
    "required": [
        "overall_score", "summary", "sections", "strengths", "risks",
        "missing_keywords", "rewrite_suggestions", "next_actions",
    ],
}

PLAN_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "match_analysis": {
            "type": "object",
            "properties": {
                "summary": {"type": "string"},
                "strengths": {"type": "array", "items": {"type": "string"}},
                "gaps": {"type": "array", "items": {"type": "string"}},
                "fit_score": {"type": "integer"},
            },
            "required": ["summary", "strengths", "gaps", "fit_score"],
        },
        "interview_strategy": {"type": "string"},
        "questions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "category": {"type": "string"},
                    "question": {"type": "string"},
                    "why_ask": {"type": "string"},
                    "reference_points": {"type": "array", "items": {"type": "string"}},
                    "follow_up_hint": {"type": "string"},
                    "source_refs": {"type": "array", "items": {"type": "string"}},
                    "difficulty": {"type": "integer"},
                },
                "required": [
                    "category", "question", "why_ask", "reference_points",
                    "follow_up_hint", "source_refs", "difficulty",
                ],
            },
        },
    },
    "required": ["match_analysis", "interview_strategy", "questions"],
}

EVALUATION_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "score": {"type": "integer"},
        "dimensions": {"type": "object", "additionalProperties": {"type": "integer"}},
        "strengths": {"type": "array", "items": {"type": "string"}},
        "improvements": {"type": "array", "items": {"type": "string"}},
        "follow_up_question": {"type": "string"},
        "next_advice": {"type": "string"},
    },
    "required": [
        "score", "dimensions", "strengths", "improvements",
        "follow_up_question", "next_advice",
    ],
}

DIAGNOSIS_DIMENSIONS = ["岗位匹配", "经历与项目深度", "量化成果", "技能表达", "结构与可读性"]

FOCUS_TERMS = [
    "RAG", "Agent", "MCP", "A2A", "Prompt", "LLM", "Transformer", "PyTorch",
    "LoRA", "SFT", "DPO", "GRPO", "RLVR", "KV Cache", "vLLM", "知识图谱",
    "知识工程", "数据工程", "项目管理", "系统设计", "Python", "React", "FastAPI",
    "SQL", "Harness", "RSI", "Context Engineering",
]


def _resume_excerpt(resume: ResumeProfile | None, limit: int = 4000) -> str:
    if resume is None:
        return "（未提供简历）"
    return (resume.text_md or "")[:limit]


def _focus_keywords(text: str) -> list[str]:
    lowered = text.casefold()
    found = [term for term in FOCUS_TERMS if term.casefold() in lowered]
    return found[:4]


def build_search_queries(company: str, role: str, jd: str, resume_text: str) -> list[str]:
    keywords = _focus_keywords(f"{jd} {resume_text}")
    if keywords:
        target = " ".join(part for part in [company.strip(), role.strip()] if part)
        queries = [
            f"{' '.join(keywords[:3])} 面试题",
            f"{target} 面试题 面经".strip(),
        ]
    else:
        queries = [
            f"{role.strip()} 面试题 面经".strip(),
            f"{role.strip()} interview questions 2026".strip(),
        ]
    return list(dict.fromkeys(query for query in queries if query))[:2]


async def _call_chat_json(
    config: llm.LlmConfig,
    messages: list[dict[str, str]],
    schema: dict[str, Any],
) -> Any:
    try:
        return await llm.chat_json(
            config.base_url, config.model, messages, schema, timeout=150.0
        )
    except llm.LlmError as exc:
        raise AiInterviewError(f"AI 模型调用失败：{exc}", 502) from exc


async def diagnose_resume(
    db: Session,
    settings: Settings,
    resume: ResumeProfile,
    *,
    company: str = "",
    role: str = "",
    jd: str = "",
) -> dict[str, Any]:
    config = llm.resolve_config(db, settings)
    system = (
        "你是一名严格、诚实、建设性的资深技术面试官与简历顾问。请只依据候选人简历中"
        "真实出现的信息进行诊断，不得编造经历、数字或技术栈；如果缺少量化结果，请指出"
        "“缺少证据”而不是替你虚构数字。改写建议必须保留原有事实，只改变表达结构。"
        "请用中文输出，并只返回符合要求的 JSON。"
    )
    user = f"""目标公司：{company or '未指定'}；目标岗位：{role or '未指定'}
岗位 JD：{jd[:1500] if jd else '（未提供 JD，按通用技术岗位评估）'}
候选人简历：
{_resume_excerpt(resume, 6000)}

请用精简中文输出合法 JSON：
- overall_score（0–100）与 summary（2 句内）
- sections：5 个维度各一条（dimension/score/comment，comment 一句话）：
  {('、'.join(DIAGNOSIS_DIMENSIONS))}
- strengths（2–3 条）、risks（2–3 条）、missing_keywords（缺失的 JD 关键词）
- rewrite_suggestions（1–2 条：original 摘录原句，rewrite 给出不虚构事实的改写，why 一句原因）
- next_actions（2–3 条）
只输出 JSON，不要输出推理过程；不要编造简历中没有的经历或数字。"""
    data = await _call_chat_json(
        config,
        [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        DIAGNOSIS_SCHEMA,
    )
    try:
        diagnosis = ResumeDiagnosis.model_validate(data)
    except ValidationError as exc:
        raise AiInterviewError("AI 返回的简历诊断结构不完整，请重试", 502) from exc
    payload = diagnosis.model_dump()
    payload["model"] = config.model
    payload["target_company"] = company
    payload["target_role"] = role
    now = utcnow()
    resume.diagnosis_json = payload
    resume.diagnosed_at = now
    resume.updated_at = now
    db.add(resume)
    db.commit()
    db.refresh(resume)
    return {"resume": resume, "model": config.model, "diagnosed_at": now}


async def generate_plan(
    db: Session,
    settings: Settings,
    resume: ResumeProfile,
    *,
    company: str,
    role: str,
    jd: str,
    question_count: int = 6,
    use_web_search: bool = True,
) -> dict[str, Any]:
    role = role.strip()
    company = company.strip()
    if not role:
        raise AiInterviewError("请填写目标岗位", 422)
    if not (3 <= question_count <= 10):
        raise AiInterviewError("题目数量需在 3–10 之间", 422)
    queries = build_search_queries(company, role, jd, resume.text_md)
    if use_web_search:
        search_results = await web_search.search_web(
            queries, max_results_per_query=4, timeout=12.0
        )
    else:
        search_results = {"queries": [], "results": [], "errors": []}

    search_text = "\n".join(
        f"- [{item['title']}]({item['url']})：{str(item.get('snippet', ''))[:320]}"
        for item in search_results.get("results", [])[:6]
    ) or "（联网搜索没有返回可用结果，请基于简历与 JD 出题，不要编造外部面经。）"

    config = llm.resolve_config(db, settings)
    system = (
        "你是一名资深技术面试官。请根据候选人简历、目标公司/岗位、JD 和联网搜索到的"
        "公开面经线索，设计有针对性的模拟面试题。不要编造候选人的经历或数据；问题要能"
        "验证简历中的真实项目和 JD 核心能力。如果使用联网搜索资料，请在 source_refs 中"
        "引用对应 URL；也可引用 resume / jd。请用中文输出，只返回符合要求的 JSON。"
    )
    user = f"""目标公司：{company or '未指定'}；目标岗位：{role}
岗位 JD：{jd[:2500] if jd else '（未提供 JD）'}
候选人简历：
{_resume_excerpt(resume, 5000)}
联网搜索线索：
{search_text[:4000]}

请用精简中文输出合法 JSON：
- match_analysis：summary（2 句内）、strengths（2–3 条）、gaps（2–3 条）、fit_score（0–100）
- interview_strategy（1–2 句）
- questions：恰好 {question_count} 道，按需覆盖 resume_project（深挖简历项目/指标/排障）、
  technical（核心技术原理）、jd_requirements（JD 关键要求）、
  system_design（系统设计）、behavioral（协作复盘）
  每题含 category、question、why_ask（一句）、reference_points（3–5 条要点）、
  follow_up_hint（一句）、source_refs（引用搜索 URL 或 resume/jd）、difficulty（1–5）
只输出 JSON，不要输出推理过程；不要编造简历中没有的经历或数据。"""
    data = await _call_chat_json(
        config,
        [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        PLAN_SCHEMA,
    )
    try:
        generated = GeneratedPlan.model_validate(data)
    except ValidationError as exc:
        raise AiInterviewError("AI 返回的面试计划结构不完整，请重试", 502) from exc

    questions: list[dict[str, Any]] = []
    for index, question in enumerate(generated.questions[:question_count]):
        payload = question.model_dump()
        payload["id"] = f"q{index + 1}"
        payload["question"] = payload["question"].strip()
        payload["category"] = (payload.get("category") or "general").strip()
        payload["why_ask"] = (payload.get("why_ask") or "").strip()
        payload["follow_up_hint"] = (payload.get("follow_up_hint") or "").strip()
        payload["source_refs"] = [str(ref) for ref in payload.get("source_refs") or []]
        payload["reference_points"] = [
            str(point) for point in payload.get("reference_points") or []
        ]
        questions.append(payload)

    match_payload = generated.match_analysis.model_dump()
    match_payload["interview_strategy"] = generated.interview_strategy
    plan = AiInterviewPlan(
        id=str(uuid.uuid4()),
        resume_id=resume.id,
        company=company,
        role=role,
        jd_text=jd.strip(),
        questions_json=questions,
        match_analysis_json=match_payload,
        search_results_json=search_results,
        model=config.model,
        created_at=utcnow(),
    )
    db.add(plan)
    db.commit()
    db.refresh(plan)
    return plan_payload(plan)


def plan_payload(plan: AiInterviewPlan) -> dict[str, Any]:
    return {
        "id": plan.id,
        "resume_id": plan.resume_id,
        "company": plan.company,
        "role": plan.role,
        "jd": plan.jd_text,
        "questions": list(plan.questions_json or []),
        "match_analysis": dict(plan.match_analysis_json or {}),
        "search_results": dict(plan.search_results_json or {}),
        "model": plan.model,
        "created_at": iso(plan.created_at),
    }


def _public_pending(pending: dict[str, Any] | None) -> dict[str, Any] | None:
    if not pending:
        return None
    return {
        "kind": pending.get("kind", "main"),
        "main_index": int(pending.get("main_index", 0)),
        "prompt": pending.get("prompt", ""),
        "category": pending.get("category", "general"),
        "difficulty": int(pending.get("difficulty", 3)),
    }


def _pending_from_question(
    question: dict[str, Any], main_index: int, kind: str = "main", **extra: Any
) -> dict[str, Any]:
    return {
        "kind": kind,
        "main_index": main_index,
        "prompt": extra.get("prompt") or question.get("question", ""),
        "main_prompt": extra.get("main_prompt") or question.get("question", ""),
        "category": question.get("category", "general"),
        "difficulty": int(question.get("difficulty", 3)),
        "reference_points": list(question.get("reference_points") or []),
        "follow_up_hint": question.get("follow_up_hint", ""),
        "source_refs": list(question.get("source_refs") or []),
        "id": question.get("id", ""),
    }


def run_state(run: AiInterviewRun) -> dict[str, Any]:
    return {
        "id": run.id,
        "plan_id": run.plan_id,
        "resume_id": run.resume_id,
        "company": run.company,
        "role": run.role,
        "status": run.status,
        "total_questions": len(run.questions_json or []),
        "current_main_index": int((run.pending_question_json or {}).get("main_index", 0)),
        "pending_question": _public_pending(run.pending_question_json),
        "turns_count": len(run.turns_json or []),
        "last_evaluation": run.last_evaluation_json,
        "total_score": run.total_score,
        "started_at": iso(run.started_at),
        "completed_at": iso(run.completed_at),
        "created_at": iso(run.created_at),
    }


def get_ai_interview_state(db: Session, run_id: str) -> dict[str, Any]:
    return run_state(_get_run(db, run_id))


def _get_run(db: Session, run_id: str) -> AiInterviewRun:
    run = db.get(AiInterviewRun, run_id)
    if run is None:
        raise AiInterviewError(f"AI 面试会话不存在：{run_id}", 404)
    return run


def start_ai_interview(db: Session, plan_id: str) -> dict[str, Any]:
    plan = db.get(AiInterviewPlan, plan_id)
    if plan is None:
        raise AiInterviewError(f"面试计划不存在：{plan_id}", 404)
    questions = list(plan.questions_json or [])
    if not questions:
        raise AiInterviewError("该面试计划没有题目，请重新生成", 422)
    now = utcnow()
    pending = _pending_from_question(questions[0], 0)
    run = AiInterviewRun(
        id=str(uuid.uuid4()),
        plan_id=plan.id,
        resume_id=plan.resume_id,
        company=plan.company,
        role=plan.role,
        jd_text=plan.jd_text,
        status="in_progress",
        questions_json=questions,
        pending_question_json=pending,
        turns_json=[],
        last_evaluation_json=None,
        started_at=now,
        created_at=now,
        updated_at=now,
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run_state(run)


def _normalize_evaluation(data: AiEvaluation) -> dict[str, Any]:
    evaluation = data.model_dump()
    evaluation["score"] = max(0, min(100, int(evaluation.get("score", 0))))
    dims: dict[str, int] = {}
    for key, value in (evaluation.get("dimensions") or {}).items():
        try:
            dims[str(key)] = max(0, min(100, int(value)))
        except (TypeError, ValueError):
            continue
    if not dims:
        dims = {"综合表现": evaluation["score"]}
    evaluation["dimensions"] = dims
    evaluation["strengths"] = [str(item) for item in evaluation.get("strengths") or []][:5]
    evaluation["improvements"] = [str(item) for item in evaluation.get("improvements") or []][:5]
    evaluation["follow_up_question"] = str(evaluation.get("follow_up_question") or "").strip()
    return evaluation


async def submit_answer(
    db: Session,
    settings: Settings,
    run_id: str,
    answer: str,
) -> dict[str, Any]:
    run = _get_run(db, run_id)
    if run.status != "in_progress":
        raise AiInterviewError("本场 AI 面试已结束，不能继续作答", 409)
    pending = run.pending_question_json
    if not pending:
        raise AiInterviewError("当前没有待回答问题", 409)
    cleaned = answer.strip()
    if not cleaned:
        raise AiInterviewError("请先填写回答", 422)

    config = llm.resolve_config(db, settings)
    resume = db.get(ResumeProfile, run.resume_id) if run.resume_id else None
    stage_label = "追问" if pending.get("kind") == "follow_up" else "主问题"
    system = (
        "你是一名严格、诚实、建设性的技术面试官，正在一对一模拟面试。"
        "只根据候选人的回答内容评分，不因简历光环给高分；回答没有提到的要点不要假设他会。"
        "分数 0–100，维度包含 准确性、结构、深度、表达（各 0–100）。"
        "用中文点评并只返回符合要求的 JSON。"
    )
    user = f"""目标公司/岗位：{run.company or '未指定'} / {run.role}
岗位 JD 摘要：{run.jd_text[:800] if run.jd_text else '（未提供）'}
候选人简历摘要：{_resume_excerpt(resume, 1800)}

原问题（{stage_label}）：{pending.get('main_prompt', pending.get('prompt', ''))}
当前题目：{pending.get('prompt', '')}
参考要点（仅供评估）：{pending.get('reference_points', [])}
候选人回答：
{cleaned[:3500]}

请用精简中文输出合法 JSON 评价这次回答：
- score（0–100）
- dimensions：准确性、结构、深度、表达 各 0–100
- strengths（2 条具体优点）、improvements（2 条具体改进建议）
- follow_up_question：仅当前是主问题且回答确有明显空白/事实风险/值得深挖时
  追问 1 个问题，否则空字符串
- next_advice：一句建议
只输出 JSON，不要输出推理过程；不要假设候选人说过没说的内容。"""
    data = await _call_chat_json(
        config,
        [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        EVALUATION_SCHEMA,
    )
    try:
        evaluation = _normalize_evaluation(AiEvaluation.model_validate(data))
    except ValidationError as exc:
        raise AiInterviewError("AI 考官返回的评分结构不完整，请重试", 502) from exc

    now = utcnow()
    turns = list(run.turns_json or [])
    turns.append(
        {
            "index": len(turns),
            "main_index": int(pending.get("main_index", 0)),
            "kind": pending.get("kind", "main"),
            "prompt": pending.get("prompt", ""),
            "main_prompt": pending.get("main_prompt", ""),
            "category": pending.get("category", "general"),
            "answer": cleaned,
            "evaluation": evaluation,
            "answered_at": iso(now),
        }
    )
    run.turns_json = turns
    run.last_evaluation_json = evaluation
    follow_up = evaluation.get("follow_up_question", "").strip()
    questions = list(run.questions_json or [])
    if pending.get("kind") == "main" and follow_up:
        run.pending_question_json = _pending_from_question(
            questions[int(pending.get("main_index", 0))],
            int(pending.get("main_index", 0)),
            kind="follow_up",
            prompt=follow_up,
            main_prompt=pending.get("main_prompt", pending.get("prompt", "")),
        )
    else:
        next_index = int(pending.get("main_index", 0)) + 1
        if next_index >= len(questions):
            run.pending_question_json = None
            run.status = "completed"
            run.completed_at = now
            scores = [
                float(turn["evaluation"]["score"])
                for turn in turns
                if isinstance(turn.get("evaluation"), dict)
            ]
            run.total_score = round(sum(scores) / len(scores), 1) if scores else 0.0
        else:
            run.pending_question_json = _pending_from_question(questions[next_index], next_index)
    run.updated_at = now
    db.add(run)
    db.commit()
    db.refresh(run)
    return run_state(run)


def abandon_ai_interview(db: Session, run_id: str) -> dict[str, Any]:
    run = _get_run(db, run_id)
    if run.status == "in_progress":
        run.status = "abandoned"
        run.completed_at = utcnow()
        run.pending_question_json = None
        run.updated_at = utcnow()
        db.add(run)
        db.commit()
        db.refresh(run)
    return run_state(run)


def get_ai_report(db: Session, run_id: str) -> dict[str, Any]:
    run = _get_run(db, run_id)
    if run.status != "completed":
        raise AiInterviewError("AI 面试尚未完成，不能生成报告", 409)
    turns = list(run.turns_json or [])
    dims_acc: dict[str, list[int]] = {}
    strengths: list[str] = []
    improvements: list[str] = []
    for turn in turns:
        evaluation = turn.get("evaluation") or {}
        for dimension, value in (evaluation.get("dimensions") or {}).items():
            try:
                dims_acc.setdefault(str(dimension), []).append(int(value))
            except (TypeError, ValueError):
                continue
        for item in evaluation.get("strengths") or []:
            if item not in strengths:
                strengths.append(str(item))
        for item in evaluation.get("improvements") or []:
            if item not in improvements:
                improvements.append(str(item))
    dimensions = [
        {
            "dimension": dimension,
            "score": round(sum(values) / len(values), 1),
            "items_count": len(values),
        }
        for dimension, values in dims_acc.items()
    ]
    score = float(run.total_score or 0)
    if score >= 80:
        summary = "整体表现稳定，回答有结构且能落到具体经历；下一步重点打磨追问中的边界与取舍表达。"
    elif score >= 60:
        summary = (
            "基础回答能覆盖主要问题，但深度和量化证据还不够稳定；"
            "建议按改进项补充项目细节后再模拟一轮。"
        )
    else:
        summary = (
            "当前回答与目标岗位仍有明显差距；先补齐基础概念与简历项目的真实细节，"
            "再降低难度逐步练习。"
        )
    return {
        "id": run.id,
        "plan_id": run.plan_id,
        "company": run.company,
        "role": run.role,
        "status": run.status,
        "total_score": run.total_score,
        "total_questions": len(run.questions_json or []),
        "answered_count": len(turns),
        "summary": summary,
        "dimensions": dimensions,
        "strengths": strengths[:8],
        "improvements": improvements[:10],
        "turns": turns,
        "started_at": iso(run.started_at),
        "completed_at": iso(run.completed_at),
    }


def ai_report_markdown(report: dict[str, Any]) -> str:
    lines = [
        "# LLM Camp AI 模拟面试报告",
        "",
        f"- 目标公司：{report.get('company') or '未指定'}",
        f"- 目标岗位：{report.get('role') or '未指定'}",
        f"- 综合得分：{report.get('total_score')} / 100",
        f"- 主问题：{report.get('total_questions')}，问答轮次：{report.get('answered_count')}",
        "",
        f"## 总体评价\n\n{report.get('summary', '')}",
        "",
        "## 分维度得分",
        "",
        "| 维度 | 得分 |",
        "| --- | --- |",
    ]
    for dimension in report.get("dimensions") or []:
        lines.append(f"| {dimension['dimension']} | {dimension['score']} |")
    lines += ["", "## 优势", ""]
    lines += [f"- {item}" for item in report.get("strengths") or []]
    lines += ["", "## 待改进", ""]
    lines += [f"- {item}" for item in report.get("improvements") or []]
    lines += ["", "## 逐轮问答", ""]
    for turn in report.get("turns") or []:
        evaluation = turn.get("evaluation") or {}
        label = "追问" if turn.get("kind") == "follow_up" else "主问题"
        lines += [
            f"### {int(turn.get('index', 0)) + 1}. [{label}] {turn.get('prompt', '')}",
            "",
            f"- 我的回答：{turn.get('answer', '')}",
            f"- 得分：{evaluation.get('score', 0)} / 100",
        ]
        if evaluation.get("follow_up_question"):
            lines.append(f"- 考官追问：{evaluation['follow_up_question']}")
        for item in evaluation.get("strengths") or []:
            lines.append(f"- 优点：{item}")
        for item in evaluation.get("improvements") or []:
            lines.append(f"- 改进：{item}")
        lines.append("")
    return "\n".join(lines).strip() + "\n"
