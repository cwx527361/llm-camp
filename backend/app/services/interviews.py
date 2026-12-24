"""Interview mode: session builder, deterministic grading, reports and history."""

from __future__ import annotations

import random
import uuid
from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.serializers import iso
from app.db.models import (
    InterviewItem,
    InterviewScore,
    InterviewSession,
    Question,
    Unit,
    utcnow,
)
from app.services.grading import UnsupportedQuestionType, grade_question


class InterviewError(ValueError):
    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


DEFAULT_DIMENSIONS = {
    "objective": "基础知识",
    "oral": "口述表达",
    "project": "项目深挖",
    "system": "系统设计",
}


def _read_yaml(path: Path) -> dict[str, Any]:
    if not path.exists():
        raise InterviewError(f"missing interview content: {path}", 500)
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise InterviewError(f"invalid interview content: {path}", 500)
    return data


def load_interview_content(content_dir: Path) -> dict[str, Any]:
    return _read_yaml(content_dir / "interviews.yaml")


def _modes(content: dict[str, Any]) -> list[dict[str, Any]]:
    return [mode for mode in content.get("modes") or [] if isinstance(mode, dict)]


def _mode(content: dict[str, Any], mode_id: str) -> dict[str, Any]:
    for mode in _modes(content):
        if mode.get("id") == mode_id:
            return mode
    raise InterviewError(f"未知的面试模式：{mode_id}", 422)


def interview_meta(content_dir: Path) -> dict[str, Any]:
    content = load_interview_content(content_dir)
    presets = content.get("items") or {}
    modes = []
    for mode in _modes(content):
        modes.append(
            {
                "id": mode["id"],
                "name": mode["name"],
                "icon": mode.get("icon", "spark"),
                "description": mode.get("description", ""),
                "outcome": mode.get("outcome", ""),
                "item_count": int(mode.get("item_count", 5)),
                "time_per_item_sec": int(mode.get("time_per_item_sec", 90)),
                "duration_minutes": int(mode.get("duration_minutes", 10)),
            }
        )
    return {
        "version": content.get("version", 1),
        "updated_at": str(content.get("updated_at", "")),
        "modes": modes,
        "preset_counts": {
            "project": len(presets.get("project") or []),
            "system": len(presets.get("system") or []),
        },
    }


def _question_to_spec(
    question: Question, item_type: str, time_limit_sec: int
) -> dict[str, Any]:
    base: dict[str, Any] = {
        "question_type": question.type,
        "options": question.options,
        "answer": question.answer,
        "answers": (question.payload or {}).get("answers"),
        "explanation_md": question.explanation_md,
        "unit_id": question.unit_id,
        "difficulty": question.difficulty,
        "tags": list(question.tags or []),
        "time_limit_sec": time_limit_sec,
    }
    if item_type == "oral":
        base.update(
            {
                "key_points": (question.payload or {}).get("key_points") or [],
                "follow_ups": (question.payload or {}).get("follow_ups") or [],
            }
        )
    return {
        "item_type": item_type,
        "ref_id": question.id,
        "prompt_md": question.stem_md,
        "payload": base,
    }


def _preset_to_spec(
    preset: dict[str, Any], item_type: str, default_time: int
) -> dict[str, Any]:
    payload = {
        "title": preset.get("title", ""),
        "difficulty": int(preset.get("difficulty", 3)),
        "tags": list(preset.get("tags") or []),
        "linked_units": list(preset.get("linked_units") or []),
        "key_points": list(preset.get("key_points") or []),
        "follow_ups": list(preset.get("follow_ups") or []),
        "rubric_hint": preset.get("rubric_hint", ""),
        "time_limit_sec": int(preset.get("time_limit_sec", default_time)),
    }
    return {
        "item_type": item_type,
        "ref_id": str(preset["id"]),
        "prompt_md": str(preset["prompt_md"]),
        "payload": payload,
    }


def _objective_specs(
    db: Session, difficulty: int | None, limit: int, time_limit: int
) -> list[dict[str, Any]]:
    questions = list(
        db.scalars(
            select(Question).where(Question.type.in_(["single", "multi", "cloze"]))
        ).all()
    )
    if difficulty is not None:
        preferred = [q for q in questions if q.difficulty == difficulty]
        questions = preferred or questions
    if len(questions) <= limit:
        picked = questions
    else:
        picked = random.sample(questions, limit)
    return [_question_to_spec(q, "objective", time_limit) for q in picked]


def _oral_specs(
    db: Session, difficulty: int | None, limit: int, time_limit: int
) -> list[dict[str, Any]]:
    questions = list(db.scalars(select(Question).where(Question.type == "oral")).all())
    if difficulty is not None:
        preferred = [q for q in questions if q.difficulty == difficulty]
        questions = preferred or questions
    if len(questions) <= limit:
        picked = questions
    else:
        picked = random.sample(questions, limit)
    return [_question_to_spec(q, "oral", time_limit) for q in picked]


def _preset_specs(
    content: dict[str, Any],
    kind: str,
    difficulty: int | None,
    limit: int,
    time_limit: int,
) -> list[dict[str, Any]]:
    presets = list((content.get("items") or {}).get(kind) or [])
    if not presets:
        return []
    if difficulty is not None:
        preferred = [p for p in presets if int(p.get("difficulty", 3)) == difficulty]
        presets = preferred or presets
    if len(presets) > limit:
        presets = random.sample(presets, limit)
    return [_preset_to_spec(p, kind, time_limit) for p in presets]


def _build_item_specs(
    db: Session,
    content: dict[str, Any],
    mode_id: str,
    count: int | None,
    difficulty: int | None,
) -> list[dict[str, Any]]:
    mode = _mode(content, mode_id)
    default_count = int(mode.get("item_count", 5))
    time_limit = int(mode.get("time_per_item_sec", 90))
    if mode_id == "rapid":
        return _objective_specs(db, difficulty, count or default_count, time_limit)
    if mode_id == "oral":
        return _oral_specs(db, difficulty, count or default_count, time_limit)
    if mode_id == "project":
        return _preset_specs(content, "project", difficulty, count or default_count, time_limit)
    if mode_id == "system":
        return _preset_specs(content, "system", difficulty, count or default_count, time_limit)
    if mode_id == "full":
        specs: list[dict[str, Any]] = []
        specs.extend(_objective_specs(db, difficulty, 4, 60))
        specs.extend(_oral_specs(db, difficulty, 2, 90))
        specs.extend(_preset_specs(content, "project", difficulty, 1, 180))
        specs.extend(_preset_specs(content, "system", difficulty, 1, 300))
        if count is not None:
            specs = specs[: max(1, count)]
        return specs
    raise InterviewError(f"未知的面试模式：{mode_id}", 422)


def _session_items(db: Session, session_id: str) -> list[InterviewItem]:
    return list(
        db.scalars(
            select(InterviewItem)
            .where(InterviewItem.session_id == session_id)
            .order_by(InterviewItem.position)
        ).all()
    )


def _get_session(db: Session, session_id: str) -> InterviewSession:
    session = db.get(InterviewSession, session_id)
    if session is None:
        raise InterviewError(f"面试会话不存在：{session_id}", 404)
    return session


def _sanitize_item(item: InterviewItem) -> dict[str, Any]:
    payload = item.payload_json or {}
    answered = item.answered_at is not None
    data: dict[str, Any] = {
        "position": item.position,
        "item_type": item.item_type,
        "ref_id": item.ref_id,
        "prompt_md": item.prompt_md,
        "difficulty": int(payload.get("difficulty", 3)),
        "tags": list(payload.get("tags") or []),
        "time_limit_sec": int(payload.get("time_limit_sec", 90)),
        "answered": answered,
        "timed_out": item.timed_out,
        "score": item.score if answered else None,
        "correct": item.correct if answered else None,
        "self_rating": item.self_rating if answered else None,
    }
    if answered:
        data["response"] = item.response_json
        data["feedback_md"] = item.feedback_md or ""
        data["dimensions"] = dict(item.dimensions_json or {})
        if item.item_type == "objective":
            data["payload"] = {
                "type": payload.get("question_type", "single"),
                "options": payload.get("options") or [],
                "answer": payload.get("answer"),
                "answers": payload.get("answers"),
                "explanation_md": payload.get("explanation_md"),
                "unit_id": payload.get("unit_id"),
            }
        else:
            data["payload"] = {
                "title": payload.get("title", ""),
                "key_points": payload.get("key_points") or [],
                "follow_ups": payload.get("follow_ups") or [],
                "rubric_hint": payload.get("rubric_hint", ""),
                "linked_units": payload.get("linked_units") or [],
                "unit_id": payload.get("unit_id"),
            }
    else:
        if item.item_type == "objective":
            data["payload"] = {
                "type": payload.get("question_type", "single"),
                "options": payload.get("options") or [],
            }
        else:
            data["payload"] = {
                "title": payload.get("title", ""),
                "follow_up_count": len(payload.get("follow_ups") or []),
            }
    return data


def _session_state(
    db: Session, session: InterviewSession, mode_name: str
) -> dict[str, Any]:
    items = _session_items(db, session.id)
    answered_count = sum(1 for item in items if item.answered_at is not None)
    current: InterviewItem | None = None
    if session.status == "in_progress" and 0 <= session.current_index < len(items):
        current = items[session.current_index]
    return {
        "id": session.id,
        "mode": session.mode,
        "mode_name": mode_name,
        "status": session.status,
        "config": dict(session.config_json or {}),
        "current_index": session.current_index,
        "total_items": session.total_items,
        "answered_count": answered_count,
        "total_score": session.total_score,
        "created_at": iso(session.created_at),
        "started_at": iso(session.started_at),
        "completed_at": iso(session.completed_at),
        "current_item": _sanitize_item(current) if current is not None else None,
        "items": [
            {
                "position": item.position,
                "item_type": item.item_type,
                "prompt_md": item.prompt_md,
                "answered": item.answered_at is not None,
                "score": item.score if item.answered_at is not None else None,
                "timed_out": item.timed_out,
            }
            for item in items
        ],
    }


def get_interview_state(
    db: Session, content_dir: Path, session_id: str
) -> dict[str, Any]:
    session = _get_session(db, session_id)
    return _session_state(db, session, _mode_name(content_dir, session.mode))


def create_interview(
    db: Session,
    content_dir: Path,
    mode_id: str,
    count: int | None = None,
    difficulty: int | None = None,
) -> dict[str, Any]:
    content = load_interview_content(content_dir)
    mode = _mode(content, mode_id)
    specs = _build_item_specs(db, content, mode_id, count, difficulty)
    if not specs:
        raise InterviewError("题库暂时没有可用于该模式的题目", 500)
    now = utcnow()
    session = InterviewSession(
        id=str(uuid.uuid4()),
        mode=mode_id,
        status="in_progress",
        config_json={"count": len(specs), "difficulty": difficulty},
        current_index=0,
        total_items=len(specs),
        started_at=now,
        created_at=now,
        updated_at=now,
    )
    db.add(session)
    db.flush()
    for position, spec in enumerate(specs):
        db.add(
            InterviewItem(
                session_id=session.id,
                position=position,
                item_type=spec["item_type"],
                ref_id=spec["ref_id"],
                prompt_md=spec["prompt_md"],
                payload_json=spec["payload"],
            )
        )
    db.commit()
    db.refresh(session)
    return _session_state(db, session, str(mode["name"]))


def _grade_objective(payload: dict[str, Any], response: Any) -> bool:
    qtype = str(payload.get("question_type") or "single")
    question = Question(
        id="interview-snapshot",
        unit_id=str(payload.get("unit_id") or ""),
        type=qtype,
        stem_md="",
        options=payload.get("options"),
        answer=payload.get("answer"),
        payload={"answers": payload.get("answers")},
    )
    try:
        return grade_question(question, response)
    except (UnsupportedQuestionType, ValueError):
        return False


def _finish_session(db: Session, session: InterviewSession) -> None:
    items = _session_items(db, session.id)
    answered = [item for item in items if item.answered_at is not None]
    session.status = "completed"
    session.completed_at = utcnow()
    session.updated_at = utcnow()
    session.total_score = (
        round(sum(float(item.score or 0) for item in answered) / len(answered), 1)
        if answered
        else 0.0
    )
    db.execute(delete(InterviewScore).where(InterviewScore.session_id == session.id))
    aggregates: dict[str, list[float]] = {}
    for item in answered:
        for dimension, value in (item.dimensions_json or {}).items():
            aggregates.setdefault(str(dimension), []).append(float(value))
    for dimension, values in aggregates.items():
        db.add(
            InterviewScore(
                session_id=session.id,
                dimension=dimension,
                score=round(sum(values) / len(values), 1),
                max_score=100.0,
                items_count=len(values),
            )
        )
    db.commit()


def submit_answer(
    db: Session,
    content_dir: Path,
    session_id: str,
    *,
    response: Any = None,
    self_rating: int | None = None,
    timed_out: bool = False,
    time_spent_ms: int = 0,
) -> dict[str, Any]:
    session = _get_session(db, session_id)
    if session.status != "in_progress":
        raise InterviewError("面试会话已结束，不能继续作答", 409)
    items = _session_items(db, session.id)
    if not (0 <= session.current_index < len(items)):
        raise InterviewError("当前没有待作答题目", 409)
    item = items[session.current_index]
    if item.answered_at is not None:
        raise InterviewError("当前题目已作答，请进入下一题", 409)
    payload = item.payload_json or {}
    primary_dimension = DEFAULT_DIMENSIONS.get(item.item_type, "综合能力")
    now = utcnow()
    item.timed_out = bool(timed_out)
    item.time_spent_ms = max(0, int(time_spent_ms))
    item.answered_at = now

    if timed_out:
        item.response_json = response
        item.score = 0.0
        item.correct = False if item.item_type == "objective" else None
        item.self_rating = None
        item.dimensions_json = {primary_dimension: 0.0}
        item.feedback_md = "时间到，本题未作答或超时，按 0 分记录；复盘时重点看参考要点。"
    elif item.item_type == "objective":
        if response is None or response == "":
            raise InterviewError("请提交答案后再继续", 422)
        correct = _grade_objective(payload, response)
        score = 100.0 if correct else 0.0
        item.response_json = response
        item.correct = correct
        item.score = score
        item.self_rating = None
        item.dimensions_json = {primary_dimension: score}
        item.feedback_md = (
            "回答正确。"
            if correct
            else "回答错误，请对照正确答案与解析，并把对应知识点加入复习。"
        )
    else:
        if self_rating is None or not (1 <= int(self_rating) <= 5):
            raise InterviewError("主观题需要填写 1–5 的自评分", 422)
        score = float(int(self_rating) * 20)
        item.response_json = response if response is not None else ""
        item.self_rating = int(self_rating)
        item.score = score
        item.dimensions_json = {primary_dimension: score}
        item.feedback_md = (
            f"自评 {int(self_rating)}/5（{int(score)} 分）。"
            "请对照参考要点与追问链，把没答到的关键词补进笔记。"
        )
    db.add(item)
    session.updated_at = now
    db.add(session)
    db.commit()
    db.refresh(session)
    mode_name = _mode_name(content_dir, session.mode)
    return _session_state(db, session, mode_name)


def _mode_name(content_dir: Path, mode_id: str) -> str:
    try:
        content = load_interview_content(content_dir)
        for mode in _modes(content):
            if mode.get("id") == mode_id:
                return str(mode.get("name", mode_id))
    except InterviewError:
        pass
    return mode_id


def next_item(db: Session, content_dir: Path, session_id: str) -> dict[str, Any]:
    session = _get_session(db, session_id)
    if session.status != "in_progress":
        return _session_state(db, session, _mode_name(content_dir, session.mode))
    items = _session_items(db, session.id)
    if not (0 <= session.current_index < len(items)):
        raise InterviewError("当前题目索引异常", 409)
    if items[session.current_index].answered_at is None:
        raise InterviewError("请先提交当前题目的回答", 409)
    if session.current_index + 1 >= len(items):
        _finish_session(db, session)
    else:
        session.current_index += 1
        session.updated_at = utcnow()
        db.add(session)
        db.commit()
    db.refresh(session)
    return _session_state(db, session, _mode_name(content_dir, session.mode))


def finish_interview(db: Session, content_dir: Path, session_id: str) -> dict[str, Any]:
    session = _get_session(db, session_id)
    if session.status == "in_progress":
        _finish_session(db, session)
    db.refresh(session)
    return _session_state(db, session, _mode_name(content_dir, session.mode))


def abandon_interview(db: Session, content_dir: Path, session_id: str) -> dict[str, Any]:
    session = _get_session(db, session_id)
    if session.status == "in_progress":
        session.status = "abandoned"
        session.completed_at = utcnow()
        session.updated_at = utcnow()
        db.add(session)
        db.commit()
    db.refresh(session)
    return _session_state(db, session, _mode_name(content_dir, session.mode))


def list_interviews(
    db: Session, content_dir: Path, mode: str | None = None, status: str | None = None
) -> dict[str, Any]:
    statement = select(InterviewSession).order_by(InterviewSession.created_at.desc())
    if mode:
        statement = statement.where(InterviewSession.mode == mode)
    if status:
        statement = statement.where(InterviewSession.status == status)
    sessions = list(db.scalars(statement.limit(60)).all())
    mode_names = {
        str(m.get("id")): str(m.get("name", m.get("id")))
        for m in _modes(load_interview_content(content_dir))
    }
    items = []
    for session in sessions:
        answered_count = len(
            [
                it
                for it in _session_items(db, session.id)
                if it.answered_at is not None
            ]
        )
        items.append(
            {
                "id": session.id,
                "mode": session.mode,
                "mode_name": mode_names.get(session.mode, session.mode),
                "status": session.status,
                "total_items": session.total_items,
                "answered_count": answered_count,
                "total_score": session.total_score,
                "created_at": iso(session.created_at),
                "completed_at": iso(session.completed_at),
            }
        )
    return {"items": items, "total": len(items)}


def report_markdown(report: dict[str, Any]) -> str:
    lines = [
        "# LLM Camp 模拟面试报告",
        "",
        f"- 模式：{report.get('mode_name')}",
        f"- 状态：{report.get('status')}",
        f"- 得分：{report.get('total_score')} / 100",
        f"- 题数：{report.get('answered_count')}/{report.get('total_items')}",
        f"- 开始：{report.get('started_at')}",
        f"- 完成：{report.get('completed_at')}",
        "",
        "## 分维度得分",
        "",
        "| 维度 | 得分 | 题数 |",
        "| --- | --- | --- |",
    ]
    for dimension in report.get("dimensions") or []:
        lines.append(
            f"| {dimension['dimension']} | {dimension['score']} | {dimension['items_count']} |"
        )
    weak_tags = report.get("weak_tags") or []
    lines += ["", "## 弱项标签", ""]
    if weak_tags:
        for item in weak_tags:
            lines.append(f"- `{item['tag']}` × {item['count']}")
    else:
        lines.append("- 本次没有明显弱项标签，继续用综合模拟与口述保持手感。")
    lines += ["", "## 推荐复习单元", ""]
    for unit in report.get("recommended_units") or []:
        lines.append(f"- [{unit['title']}](/units/{unit['slug']})：{unit.get('summary', '')}")

    lines += ["", "## 逐题记录", ""]
    for item in report.get("items") or []:
        lines += [
            f"### {item['position'] + 1}. [{item['item_type']}] {item['prompt_md']}",
            "",
            f"- 得分：{item.get('score')} / 100"
            + (f"（自评 {item['self_rating']}/5）" if item.get("self_rating") is not None else ""),
        ]
        if item.get("timed_out"):
            lines.append("- 状态：超时未作答")
        if item.get("response") not in (None, ""):
            lines.append(f"- 我的回答：{item['response']}")
        feedback = item.get("feedback") or {}
        if feedback.get("explanation_md"):
            lines.append(f"- 解析：{feedback['explanation_md']}")
        if feedback.get("key_points"):
            lines.append("- 参考要点：")
            for point in feedback["key_points"]:
                lines.append(f"  - {point}")
        if feedback.get("follow_ups"):
            lines.append("- 追问链：")
            for follow in feedback["follow_ups"]:
                question = follow.get("question") if isinstance(follow, dict) else follow
                lines.append(f"  - {question}")
        lines.append("")
    return "\n".join(lines).strip() + "\n"


def get_report(db: Session, content_dir: Path, session_id: str) -> dict[str, Any]:
    session = _get_session(db, session_id)
    if session.status != "completed":
        raise InterviewError("面试尚未完成，不能生成报告", 409)
    items = _session_items(db, session.id)
    dimensions = list(
        db.scalars(
            select(InterviewScore)
            .where(InterviewScore.session_id == session.id)
            .order_by(InterviewScore.id)
        ).all()
    )
    weak_tags: dict[str, int] = {}
    weak_unit_ids: list[str] = []
    report_items: list[dict[str, Any]] = []
    for item in items:
        payload = item.payload_json or {}
        public = _sanitize_item(item)
        feedback: dict[str, Any] = {"feedback_md": item.feedback_md or ""}
        if item.item_type == "objective":
            feedback.update(
                {
                    "answer": payload.get("answer"),
                    "answers": payload.get("answers"),
                    "explanation_md": payload.get("explanation_md"),
                }
            )
        else:
            feedback.update(
                {
                    "key_points": payload.get("key_points") or [],
                    "follow_ups": payload.get("follow_ups") or [],
                    "rubric_hint": payload.get("rubric_hint", ""),
                    "linked_units": payload.get("linked_units") or [],
                }
            )
        is_weak = item.answered_at is not None and (
            item.correct is False
            or (item.self_rating is not None and item.self_rating <= 2)
            or item.timed_out
        )
        if is_weak:
            for tag in payload.get("tags") or []:
                weak_tags[str(tag)] = weak_tags.get(str(tag), 0) + 1
            linked = payload.get("linked_units") or []
            if not linked and payload.get("unit_id"):
                linked = [payload["unit_id"]]
            for unit_id in linked:
                if unit_id not in weak_unit_ids:
                    weak_unit_ids.append(str(unit_id))
        public["feedback"] = feedback
        public["answered"] = item.answered_at is not None
        public["timed_out"] = item.timed_out
        report_items.append(public)

    if not weak_unit_ids:
        for item in items:
            payload = item.payload_json or {}
            linked = payload.get("linked_units") or []
            if not linked and payload.get("unit_id"):
                linked = [payload["unit_id"]]
            for unit_id in linked:
                if unit_id not in weak_unit_ids:
                    weak_unit_ids.append(str(unit_id))
    recommended: list[dict[str, Any]] = []
    for unit_id in weak_unit_ids[:6]:
        unit = db.get(Unit, unit_id)
        if unit is not None:
            recommended.append(
                {
                    "id": unit.id,
                    "slug": unit.slug,
                    "title": unit.title,
                    "summary": unit.summary,
                }
            )
    duration_sec = 0
    if session.completed_at is not None:
        from app.services.fsrs import as_utc

        started = as_utc(session.started_at)
        completed = as_utc(session.completed_at)
        if started and completed:
            duration_sec = max(0, int((completed - started).total_seconds()))
    return {
        "id": session.id,
        "mode": session.mode,
        "mode_name": _mode_name(content_dir, session.mode),
        "status": session.status,
        "total_score": session.total_score,
        "total_items": session.total_items,
        "answered_count": sum(1 for item in items if item.answered_at is not None),
        "duration_sec": duration_sec,
        "started_at": iso(session.started_at),
        "completed_at": iso(session.completed_at),
        "dimensions": [
            {
                "dimension": score.dimension,
                "score": score.score,
                "max_score": score.max_score,
                "items_count": score.items_count,
            }
            for score in dimensions
        ],
        "weak_tags": [
            {"tag": tag, "count": count}
            for tag, count in sorted(weak_tags.items(), key=lambda pair: (-pair[1], pair[0]))
        ][:8],
        "recommended_units": recommended,
        "items": report_items,
    }
