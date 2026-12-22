"""Tutor prompt builders, structured output models and validation helpers."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any, Literal, TypeVar

from pydantic import BaseModel, Field, ValidationError, model_validator

from app.services import llm
from app.services.llm import LlmConfig

T = TypeVar("T", bound=BaseModel)

AI_NOTICE = "AI 生成 · 请核对"


class GeneratedFollowUp(BaseModel):
    question: str
    hit_points: list[str] = Field(default_factory=list)
    model_answer: str | None = None


class GeneratedQuestion(BaseModel):
    type: Literal["single", "multi", "cloze", "oral"]
    stem_md: str = Field(min_length=1)
    options: list[str] | None = None
    answer: str | list[str] | None = None
    explanation_md: str | None = None
    difficulty: int = Field(default=2, ge=1, le=5)
    tags: list[str] = Field(default_factory=list)
    template: str | None = None
    answers: list[str] | None = None
    key_points: list[str] | None = None
    follow_ups: list[GeneratedFollowUp] | None = None
    rubric: dict[str, Any] | None = None

    @model_validator(mode="after")
    def validate_by_type(self) -> GeneratedQuestion:
        if self.type == "single":
            if not self.options or len(self.options) < 2:
                raise ValueError("single question needs at least 2 options")
            if not isinstance(self.answer, str) or not self.answer.strip():
                raise ValueError("single question needs an answer letter")
        elif self.type == "multi":
            if not self.options or len(self.options) < 2:
                raise ValueError("multi question needs at least 2 options")
            if not isinstance(self.answer, list) or not self.answer:
                raise ValueError("multi question needs an answer list")
        elif self.type == "cloze":
            if not self.template or "{{1}}" not in self.template:
                raise ValueError("cloze question needs a {{1}} placeholder template")
            if not self.answers:
                raise ValueError("cloze question needs answers")
        elif self.type == "oral":
            if not self.key_points:
                raise ValueError("oral question needs key_points")
            if not self.follow_ups:
                raise ValueError("oral question needs follow_ups")
        return self


class GenerateQuestionsResult(BaseModel):
    questions: list[GeneratedQuestion] = Field(min_length=1)


class DimensionScore(BaseModel):
    dimension: str
    score: float = Field(ge=0, le=5)
    max_score: float = Field(default=5, gt=0)
    comment: str = ""


class OralGradeResult(BaseModel):
    total_score: float = Field(ge=0, le=5)
    max_score: float = Field(default=5, gt=0)
    passed: bool
    dimensions: list[DimensionScore] = Field(min_length=1)
    hit_points: list[str] = Field(default_factory=list)
    missing_points: list[str] = Field(default_factory=list)
    improved_answer: str = ""
    follow_up_questions: list[str] = Field(default_factory=list)


class StudyPlanTask(BaseModel):
    title: str = Field(min_length=1)
    description: str = ""
    minutes: int = Field(ge=1, le=30)
    type: str = "study"


class StudyPlanResult(BaseModel):
    summary: str
    total_minutes: int = Field(ge=1, le=20)
    tasks: list[StudyPlanTask] = Field(min_length=1)


QUESTION_ITEM_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "type": {"type": "string", "enum": ["single", "multi", "cloze", "oral"]},
        "stem_md": {"type": "string"},
        "options": {"type": "array", "items": {"type": "string"}},
        "answer": {"type": ["string", "array"]},
        "explanation_md": {"type": "string"},
        "difficulty": {"type": "integer"},
        "tags": {"type": "array", "items": {"type": "string"}},
        "template": {"type": "string"},
        "answers": {"type": "array", "items": {"type": "string"}},
        "key_points": {"type": "array", "items": {"type": "string"}},
        "follow_ups": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "question": {"type": "string"},
                    "hit_points": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["question"],
            },
        },
    },
    "required": ["type", "stem_md", "explanation_md", "difficulty", "tags"],
}

GENERATE_QUESTIONS_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {"questions": {"type": "array", "items": QUESTION_ITEM_SCHEMA}},
    "required": ["questions"],
}

GRADE_ORAL_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "total_score": {"type": "number"},
        "max_score": {"type": "number"},
        "passed": {"type": "boolean"},
        "dimensions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "dimension": {"type": "string"},
                    "score": {"type": "number"},
                    "max_score": {"type": "number"},
                    "comment": {"type": "string"},
                },
                "required": ["dimension", "score", "comment"],
            },
        },
        "hit_points": {"type": "array", "items": {"type": "string"}},
        "missing_points": {"type": "array", "items": {"type": "string"}},
        "improved_answer": {"type": "string"},
        "follow_up_questions": {"type": "array", "items": {"type": "string"}},
    },
    "required": [
        "total_score",
        "passed",
        "dimensions",
        "hit_points",
        "missing_points",
        "improved_answer",
        "follow_up_questions",
    ],
}

STUDY_PLAN_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "summary": {"type": "string"},
        "total_minutes": {"type": "integer"},
        "tasks": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "description": {"type": "string"},
                    "minutes": {"type": "integer"},
                    "type": {"type": "string"},
                },
                "required": ["title", "description", "minutes"],
            },
        },
    },
    "required": ["summary", "total_minutes", "tasks"],
}


def chat_system_prompt(context: str) -> str:
    return (
        "你是 llm-camp 的本地 AI 助教，用中文回答。\n"
        "必须严格遵守：\n"
        "1. 只依据下方【检索上下文】中的事实回答，不要使用上下文之外的记忆补充事实。\n"
        "2. 如果上下文不足以回答，请明确写「内容库中没有找到依据」，不要编造来源。\n"
        "3. 在使用了某段上下文的句子后标注引用编号，例如 [1]、[2]。\n"
        "4. 解释代码时先指出现象，再给最小示例；不确定就说不确定。\n\n"
        f"【检索上下文】\n{context}"
    )


def question_generation_messages(
    unit_title: str,
    unit_content: str,
    existing_questions: list[str],
    count: int,
    difficulty: int,
) -> list[dict[str, str]]:
    existing = "\n".join(f"- {item}" for item in existing_questions[:8]) or "（暂无）"
    return [
        {
            "role": "system",
            "content": (
                "你是大模型面试题库作者。请基于给定单元内容生成变式练习题，"
                "必须返回合法 JSON，不要添加 Markdown 代码围栏。"
                "题型可用 single / multi / cloze / oral；"
                "single 提供 options 字符串数组和 answer 选项字母；"
                "multi 的 answer 是字母数组；cloze 提供含 {{1}} 的 template 与 answers；"
                "oral 提供 key_points 与至少 1 条 follow_ups。"
            ),
        },
        {
            "role": "user",
            "content": (
                f"单元：{unit_title}\n"
                f"难度（1-5）：{difficulty}\n"
                f"生成数量：{count}\n"
                f"已有题目（避免重复）：\n{existing}\n\n"
                f"单元内容节选：\n{unit_content[:6000]}"
            ),
        },
    ]


def oral_grade_messages(
    stem: str,
    key_points: list[str],
    follow_ups: list[dict[str, Any]],
    answer: str,
) -> list[dict[str, str]]:
    return [
        {
            "role": "system",
            "content": (
                "你是严格但友善的大模型面试官。请对照 rubric 给用户的口述答案评分（0-5 分）。"
                "必须只依据题目要点判断，不得编造未给出的要点；返回合法 JSON。"
                "dimensions 维度：准确性、完整性、表达清晰度；"
                "hit_points 写用户答对的要点，missing_points 写缺失要点。"
            ),
        },
        {
            "role": "user",
            "content": (
                f"题目：{stem}\n"
                f"标准要点：{key_points}\n"
                f"参考追问：{follow_ups}\n"
                f"用户回答：{answer}\n\n"
                "请返回 JSON：total_score(0-5), passed(boolean), dimensions[3 个维度], "
                "hit_points, missing_points, improved_answer, follow_up_questions。"
            ),
        },
    ]


def study_plan_messages(snapshot: dict[str, Any]) -> list[dict[str, str]]:
    return [
        {
            "role": "system",
            "content": (
                "你是 llm-camp 的学习规划助教。根据学习数据安排一个总时长不超过 20 分钟的"
                "今日学习计划。优先安排到期复习和薄弱标签，其次安排下一单元。"
                "必须返回合法 JSON，tasks 含 title/description/minutes/type。"
            ),
        },
        {
            "role": "user",
            "content": (
                "今日学习快照（JSON）：\n"
                f"{snapshot}\n\n"
                "请生成 summary、total_minutes（≤20）、tasks。"
            ),
        },
    ]


async def structured_call(
    config: LlmConfig,
    messages: list[dict[str, str]],
    schema: dict[str, Any],
    parser: Callable[[Any], T],
) -> T:
    """Call chat_json and validate; retry at most once on schema/parse failure."""
    last_error: Exception | None = None
    for attempt in range(2):
        try:
            data = await llm.chat_json(config.base_url, config.model, messages, schema)
            return parser(data)
        except ValidationError as exc:
            last_error = exc
            if attempt == 1:
                raise llm.LlmError("模型返回的结构化结果格式不正确") from exc
        except llm.LlmError as exc:
            # Retry once for malformed JSON, but not for connectivity/HTTP failures.
            if "JSON" in str(exc) and attempt == 0:
                last_error = exc
                continue
            raise
    raise llm.LlmError(f"模型返回的结构化结果格式不正确：{last_error}")
