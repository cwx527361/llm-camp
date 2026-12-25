"""AI tutor API: status, RAG chat (SSE), drafts, oral grading, and study plans."""

from __future__ import annotations

import hashlib
import json
import uuid
from collections.abc import AsyncIterator
from datetime import date, timedelta
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.serializers import iso
from app.db.models import (
    AiDraft,
    FsrsCard,
    Mistake,
    Question,
    QuestionAttempt,
    RagChunk,
    StudyTask,
    TutorMessage,
    TutorSession,
    Unit,
    UnitProgress,
    utcnow,
)
from app.db.session import get_db
from app.services import companion, fsrs, llm, rag, tutor
from app.services.llm import LlmError
from app.services.progress import local_date

router = APIRouter(tags=["tutor"])

TRACK_ORDER = {"tool": 0, "principle": 1, "frontier": 2}


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=8000)
    session_id: str | None = None
    unit_id: str | None = None


class CompanionChatRequest(BaseModel):
    unit_id: str
    intent: Literal["explain", "chat"] = "chat"
    section: str | None = None
    message: str | None = Field(default=None, max_length=4000)
    session_id: str | None = None


class GenerateQuestionsRequest(BaseModel):
    unit_id: str
    n: int = Field(default=5, ge=1, le=10)
    difficulty: int = Field(default=3, ge=1, le=5)


class GradeOralRequest(BaseModel):
    question_id: str
    answer: str = Field(min_length=1, max_length=4000)


class DraftUpdateRequest(BaseModel):
    payload: dict[str, Any] | None = None
    status: str | None = None


class StudyPlanAcceptRequest(BaseModel):
    date: str | None = None
    tasks: list[tutor.StudyPlanTask] = Field(min_length=1)


class StudyTaskUpdateRequest(BaseModel):
    done: bool


def _sse(event: str, data: Any) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _settings(request: Request) -> Any:
    return request.app.state.settings


def _resolve_unit(db: Session, unit_id: str) -> Unit | None:
    unit = db.get(Unit, unit_id)
    if unit is None:
        unit = db.scalar(select(Unit).where(Unit.slug == unit_id))
    return unit


def _unit_or_404(db: Session, unit_id: str) -> Unit:
    unit = _resolve_unit(db, unit_id)
    if unit is None:
        raise HTTPException(status_code=404, detail=f"unit not found: {unit_id}")
    return unit


def _draft_dict(draft: AiDraft) -> dict[str, Any]:
    return {
        "id": draft.id,
        "kind": draft.kind,
        "unit_id": draft.unit_id,
        "payload": draft.payload,
        "status": draft.status,
        "question_id": draft.question_id,
        "created_at": iso(draft.created_at),
        "updated_at": iso(draft.updated_at),
        "notice": tutor.AI_NOTICE,
    }


def _message_dict(message: TutorMessage) -> dict[str, Any]:
    return {
        "id": message.id,
        "session_id": message.session_id,
        "role": message.role,
        "content": message.content,
        "citations": message.citations_json or [],
        "reasoning": message.reasoning or "",
        "tool_calls": message.tool_calls_json or [],
        "created_at": iso(message.created_at),
    }


def _upsert_tool_call(tool_calls: list[dict[str, Any]], chunk: Any) -> dict[str, Any]:
    """Merge one streamed tool-call delta into an OpenAI-style call snapshot."""
    raw_index = getattr(chunk, "tool_index", 0)
    index = raw_index if isinstance(raw_index, int) and raw_index >= 0 else 0
    while len(tool_calls) <= index:
        tool_calls.append({"id": "", "name": "", "arguments": ""})
    item = tool_calls[index]
    call_id = getattr(chunk, "tool_id", "")
    if isinstance(call_id, str) and call_id:
        item["id"] = call_id
    name = getattr(chunk, "tool_name", "")
    if isinstance(name, str) and name:
        current = item.get("name", "")
        if not current or name.startswith(current):
            item["name"] = name
        elif not current.startswith(name):
            item["name"] = name
    arguments_delta = getattr(chunk, "tool_arguments_delta", "")
    if isinstance(arguments_delta, str) and arguments_delta:
        item["arguments"] += arguments_delta
    return {
        "index": index,
        "id": item["id"],
        "name": item["name"],
        "arguments": item["arguments"],
    }


async def _relay_model_stream(
    base_url: str,
    model: str,
    messages: list[dict[str, str]],
    state: dict[str, str],
    tool_calls: list[dict[str, Any]],
) -> AsyncIterator[str]:
    """Relay normalized LLM chunks as tutor SSE events.

    Content keeps the existing `delta` event name; reasoning and tool-call
    fragments use dedicated events so older clients simply ignore them.
    Plain string chunks from legacy doubles are treated as content.
    """
    async for chunk in llm.stream_chat(base_url, model, messages):
        if isinstance(chunk, str):
            if chunk:
                state["content"] += chunk
                yield _sse("delta", {"text": chunk})
            continue
        kind = getattr(chunk, "kind", "")
        if kind == "reasoning":
            text = getattr(chunk, "text", "")
            if text:
                state["reasoning"] += text
                yield _sse("reasoning", {"text": text})
        elif kind == "tool_call":
            snapshot = _upsert_tool_call(tool_calls, chunk)
            yield _sse("tool_call", snapshot)
        else:
            text = getattr(chunk, "text", "")
            if text:
                state["content"] += text
                yield _sse("delta", {"text": text})


@router.get("/tutor/status")
async def tutor_status(request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    config = llm.resolve_config(db, _settings(request))
    status = await llm.check_status(config.base_url, config.model)
    status["rag_chunks"] = len(db.scalars(select(RagChunk.id)).all())
    return status


@router.post("/rag/reindex")
def rag_reindex(request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    result = rag.reindex_rag(db, _settings(request).content_dir)
    db.commit()
    return result


@router.get("/tutor/sessions")
def list_sessions(
    mode: str | None = None,
    unit_id: str | None = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = select(TutorSession)
    if mode:
        stmt = stmt.where(TutorSession.mode == mode)
    if unit_id:
        unit = _resolve_unit(db, unit_id)
        stmt = stmt.where(TutorSession.unit_id == (unit.id if unit else unit_id))
    sessions = db.scalars(
        stmt.order_by(TutorSession.updated_at.desc(), TutorSession.created_at.desc())
    ).all()
    items = []
    for session in sessions:
        messages = db.scalars(
            select(TutorMessage)
            .where(TutorMessage.session_id == session.id)
            .order_by(TutorMessage.id)
        ).all()
        last = messages[-1].content[:80] if messages else ""
        items.append(
            {
                "id": session.id,
                "mode": session.mode,
                "title": session.title,
                "unit_id": session.unit_id,
                "message_count": len(messages),
                "last_message": last,
                "created_at": iso(session.created_at),
                "updated_at": iso(session.updated_at),
            }
        )
    return {"items": items, "total": len(items)}


@router.get("/tutor/sessions/{session_id}")
def get_session(session_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    session = db.get(TutorSession, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    messages = db.scalars(
        select(TutorMessage).where(TutorMessage.session_id == session_id).order_by(TutorMessage.id)
    ).all()
    return {
        "id": session.id,
        "mode": session.mode,
        "title": session.title,
        "unit_id": session.unit_id,
        "created_at": iso(session.created_at),
        "updated_at": iso(session.updated_at),
        "messages": [_message_dict(message) for message in messages],
    }


@router.delete("/tutor/sessions/{session_id}")
def delete_session(session_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    session = db.get(TutorSession, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    db.execute(delete(TutorMessage).where(TutorMessage.session_id == session_id))
    db.delete(session)
    db.commit()
    return {"id": session_id, "deleted": True}


@router.post("/tutor/chat")
async def tutor_chat(
    payload: ChatRequest, request: Request, db: Session = Depends(get_db)
) -> StreamingResponse:
    unit = _unit_or_404(db, payload.unit_id) if payload.unit_id else None
    now = utcnow()
    if payload.session_id:
        session = db.get(TutorSession, payload.session_id)
        if session is None:
            raise HTTPException(status_code=404, detail="session not found")
    else:
        session = TutorSession(
            id=str(uuid.uuid4()),
            mode="chat",
            title=payload.message.strip()[:50] or "新会话",
            unit_id=unit.id if unit else None,
            created_at=now,
            updated_at=now,
        )
        db.add(session)
        db.flush()

    if unit is not None and not session.unit_id:
        session.unit_id = unit.id
    session.updated_at = now

    history_messages = db.scalars(
        select(TutorMessage)
        .where(TutorMessage.session_id == session.id)
        .order_by(TutorMessage.id)
    ).all()
    history = [
        {"role": message.role, "content": message.content}
        for message in history_messages
        if message.role in {"user", "assistant"} and message.content.strip()
    ][-8:]

    user_message = TutorMessage(
        session_id=session.id,
        role="user",
        content=payload.message,
        citations_json=[],
        created_at=now,
    )
    db.add(user_message)
    db.commit()
    db.refresh(user_message)

    session_id = session.id
    user_message_id = user_message.id
    hits = rag.search_rag(
        db,
        payload.message,
        unit_id=unit.id if unit else None,
        limit=4,
    )
    citations = rag.citations_from_hits(hits)
    context = rag.build_context(hits)
    config = llm.resolve_config(db, _settings(request))
    session_factory = request.app.state.session_factory

    async def event_stream() -> AsyncIterator[str]:
        yield _sse(
            "session",
            {"session_id": session_id, "user_message_id": user_message_id},
        )
        yield _sse("citations", {"citations": citations})
        state = {"content": "", "reasoning": ""}
        tool_calls: list[dict[str, Any]] = []
        failed_message: str | None = None
        if not hits:
            state["content"] = "内容库中没有找到依据，无法基于本地教材回答这个问题。"
            yield _sse("delta", {"text": state["content"]})
        else:
            messages = [
                {"role": "system", "content": tutor.chat_system_prompt(context)},
                *history,
                {"role": "user", "content": payload.message},
            ]
            try:
                async for event in _relay_model_stream(
                    config.base_url, config.model, messages, state, tool_calls
                ):
                    yield event
            except LlmError as exc:
                failed_message = str(exc)
            except Exception:
                failed_message = "AI 助教暂时不可用"

        full_text = state["content"]
        reasoning = state["reasoning"]
        assistant_id: int | None = None
        if full_text or reasoning or tool_calls:
            with session_factory() as save_db:
                assistant = TutorMessage(
                    session_id=session_id,
                    role="assistant",
                    content=full_text,
                    citations_json=citations,
                    reasoning=reasoning or None,
                    tool_calls_json=tool_calls or None,
                    created_at=utcnow(),
                )
                save_db.add(assistant)
                save_db.flush()
                assistant_id = assistant.id
                saved_session = save_db.get(TutorSession, session_id)
                if saved_session is not None:
                    saved_session.updated_at = utcnow()
                save_db.commit()
            yield _sse(
                "done",
                {
                    "message_id": assistant_id,
                    "content": full_text,
                    "citations": citations,
                    "reasoning": reasoning,
                    "tool_calls": tool_calls,
                },
            )
        if failed_message:
            yield _sse(
                "error",
                {
                    "message": (
                        f"{failed_message}。学习、复习和测验不受影响，"
                        "请确认 LM Studio 已启动后重试。"
                    )
                },
            )

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/tutor/companion/chat")
async def companion_chat(
    payload: CompanionChatRequest, request: Request, db: Session = Depends(get_db)
) -> StreamingResponse:
    unit = _unit_or_404(db, payload.unit_id)
    available_sections = companion.sections_from_markdown(unit.content_md)
    if payload.section is not None and payload.section not in available_sections:
        raise HTTPException(
            status_code=400,
            detail=f"unknown section '{payload.section}'; available: {available_sections}",
        )
    if payload.intent == "chat":
        user_text = (payload.message or "").strip()
        if not user_text:
            raise HTTPException(status_code=400, detail="message is required for chat")
    else:
        user_text = (
            f"请讲解「{payload.section}」" if payload.section else "请带我通览这一章"
        )

    now = utcnow()
    if payload.session_id:
        session = db.get(TutorSession, payload.session_id)
        if session is None:
            raise HTTPException(status_code=404, detail="session not found")
        if session.unit_id and session.unit_id != unit.id:
            raise HTTPException(status_code=400, detail="session belongs to another unit")
        session.unit_id = unit.id
    else:
        session = TutorSession(
            id=str(uuid.uuid4()),
            mode="companion",
            title=f"陪学 · {unit.title}"[:200],
            unit_id=unit.id,
            created_at=now,
            updated_at=now,
        )
        db.add(session)
        db.flush()
    session.updated_at = now

    previous_messages = db.scalars(
        select(TutorMessage)
        .where(TutorMessage.session_id == session.id)
        .order_by(TutorMessage.id)
    ).all()
    history = [
        {"role": message.role, "content": message.content}
        for message in previous_messages
        if message.role in {"user", "assistant"} and message.content.strip()
    ][-8:]
    user_message = TutorMessage(
        session_id=session.id,
        role="user",
        content=user_text,
        citations_json=[],
        created_at=now,
    )
    db.add(user_message)
    db.commit()
    db.refresh(user_message)

    session_id = session.id
    user_message_id = user_message.id
    hits = companion.select_hits(
        db,
        unit,
        intent=payload.intent,
        message=user_text if payload.intent == "chat" else None,
        section=payload.section,
        limit=6,
    )
    citations = rag.citations_from_hits(hits)
    model_messages = companion.build_messages(
        unit,
        intent=payload.intent,
        section=payload.section,
        message=user_text if payload.intent == "chat" else None,
        hits=hits,
        history=history,
    )
    config = llm.resolve_config(db, _settings(request))
    session_factory = request.app.state.session_factory

    async def event_stream() -> AsyncIterator[str]:
        yield _sse(
            "session",
            {"session_id": session_id, "user_message_id": user_message_id},
        )
        yield _sse("citations", {"citations": citations})
        state = {"content": "", "reasoning": ""}
        tool_calls: list[dict[str, Any]] = []
        failed_message: str | None = None
        if not hits:
            state["content"] = "本章内容中没有找到依据，无法基于本地教材讲解这个问题。"
            yield _sse("delta", {"text": state["content"]})
        else:
            try:
                async for event in _relay_model_stream(
                    config.base_url, config.model, model_messages, state, tool_calls
                ):
                    yield event
            except LlmError as exc:
                failed_message = str(exc)
            except Exception:
                failed_message = "AI 陪学暂时不可用"

        full_text = state["content"]
        reasoning = state["reasoning"]
        assistant_id: int | None = None
        if full_text or reasoning or tool_calls:
            with session_factory() as save_db:
                assistant = TutorMessage(
                    session_id=session_id,
                    role="assistant",
                    content=full_text,
                    citations_json=citations,
                    reasoning=reasoning or None,
                    tool_calls_json=tool_calls or None,
                    created_at=utcnow(),
                )
                save_db.add(assistant)
                save_db.flush()
                assistant_id = assistant.id
                saved_session = save_db.get(TutorSession, session_id)
                if saved_session is not None:
                    saved_session.updated_at = utcnow()
                save_db.commit()
            yield _sse(
                "done",
                {
                    "message_id": assistant_id,
                    "content": full_text,
                    "citations": citations,
                    "reasoning": reasoning,
                    "tool_calls": tool_calls,
                },
            )
        if failed_message:
            yield _sse(
                "error",
                {
                    "message": (
                        f"{failed_message}。本章阅读与随堂测验不受影响，"
                        "请确认 LM Studio 已启动后重试。"
                    )
                },
            )

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/tutor/generate-questions")
async def generate_questions(
    payload: GenerateQuestionsRequest, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    unit = _unit_or_404(db, payload.unit_id)
    config = llm.resolve_config(db, _settings(request))
    existing = db.scalars(
        select(Question.stem_md).where(Question.unit_id == unit.id).order_by(Question.id)
    ).all()
    messages = tutor.question_generation_messages(
        unit.title,
        unit.content_md,
        list(existing),
        payload.n,
        payload.difficulty,
    )
    try:
        result = await tutor.structured_call(
            config,
            messages,
            tutor.GENERATE_QUESTIONS_SCHEMA,
            tutor.GenerateQuestionsResult.model_validate,
        )
    except LlmError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"{exc}。AI 助教不可用，学习与复习不受影响。",
        ) from exc

    now = utcnow()
    drafts: list[AiDraft] = []
    for question in result.questions[: payload.n]:
        draft = AiDraft(
            id=str(uuid.uuid4()),
            kind="question",
            unit_id=unit.id,
            payload=question.model_dump(exclude_none=True),
            status="draft",
            created_at=now,
            updated_at=now,
        )
        db.add(draft)
        drafts.append(draft)
    db.commit()
    return {
        "drafts": [_draft_dict(draft) for draft in drafts],
        "notice": tutor.AI_NOTICE,
        "model": config.model,
        "requested": payload.n,
    }


@router.get("/tutor/drafts")
def list_drafts(
    status: Annotated[str | None, Query()] = None,
    unit_id: Annotated[str | None, Query()] = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = select(AiDraft).order_by(AiDraft.updated_at.desc(), AiDraft.created_at.desc())
    if status:
        stmt = stmt.where(AiDraft.status == status)
    if unit_id:
        unit = _resolve_unit(db, unit_id)
        stmt = stmt.where(AiDraft.unit_id == (unit.id if unit else unit_id))
    drafts = db.scalars(stmt).all()
    return {
        "items": [_draft_dict(draft) for draft in drafts],
        "total": len(drafts),
        "notice": tutor.AI_NOTICE,
    }


@router.patch("/tutor/drafts/{draft_id}")
def update_draft(
    draft_id: str, payload: DraftUpdateRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    draft = db.get(AiDraft, draft_id)
    if draft is None:
        raise HTTPException(status_code=404, detail="draft not found")
    if payload.payload is not None:
        if draft.kind == "question":
            try:
                question = tutor.GeneratedQuestion.model_validate(payload.payload)
            except Exception as exc:
                raise HTTPException(
                    status_code=400, detail=f"invalid question payload: {exc}"
                ) from exc
            draft.payload = question.model_dump(exclude_none=True)
        else:
            draft.payload = payload.payload
    if payload.status is not None:
        if payload.status not in {"draft", "discarded"}:
            raise HTTPException(status_code=400, detail="status must be draft or discarded")
        draft.status = payload.status
    draft.updated_at = utcnow()
    db.commit()
    return {"draft": _draft_dict(draft), "notice": tutor.AI_NOTICE}


@router.post("/tutor/drafts/{draft_id}/accept")
def accept_draft(draft_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    draft = db.get(AiDraft, draft_id)
    if draft is None:
        raise HTTPException(status_code=404, detail="draft not found")
    if draft.kind != "question":
        raise HTTPException(status_code=400, detail="only question drafts can be accepted")
    if draft.question_id:
        existing = db.get(Question, draft.question_id)
        if existing is not None:
            return {
                "draft": _draft_dict(draft),
                "question_id": existing.id,
                "notice": tutor.AI_NOTICE,
            }
    try:
        generated = tutor.GeneratedQuestion.model_validate(draft.payload)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"invalid question payload: {exc}") from exc
    if not draft.unit_id or db.get(Unit, draft.unit_id) is None:
        raise HTTPException(status_code=400, detail="draft has no valid unit_id")
    base_keys = {"type", "stem_md", "options", "answer", "explanation_md", "difficulty", "tags"}
    extras = generated.model_dump(exclude_none=True)
    payload_extra = {key: value for key, value in extras.items() if key not in base_keys}
    now = utcnow()
    question = Question(
        id=f"ai-{uuid.uuid4().hex[:12]}",
        unit_id=draft.unit_id,
        type=generated.type,
        stem_md=generated.stem_md,
        options=generated.options,
        answer=generated.answer,
        explanation_md=generated.explanation_md,
        difficulty=generated.difficulty,
        bloom="understand",
        tags=generated.tags,
        source={
            "kind": "ai_generated",
            "url": f"local://ai-draft/{draft.id}",
            "license": "MIT",
        },
        status="draft",
        version=1,
        payload=payload_extra,
        content_hash=hashlib.sha256(
            json.dumps(extras, ensure_ascii=False, sort_keys=True).encode("utf-8")
        ).hexdigest(),
        updated_at=now,
    )
    db.add(question)
    draft.status = "accepted"
    draft.question_id = question.id
    draft.updated_at = now
    db.commit()
    return {
        "draft": _draft_dict(draft),
        "question_id": question.id,
        "notice": tutor.AI_NOTICE,
    }


@router.post("/tutor/drafts/{draft_id}/discard")
def discard_draft(draft_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    draft = db.get(AiDraft, draft_id)
    if draft is None:
        raise HTTPException(status_code=404, detail="draft not found")
    draft.status = "discarded"
    draft.updated_at = utcnow()
    db.commit()
    return {"draft": _draft_dict(draft), "notice": tutor.AI_NOTICE}


@router.post("/tutor/grade-oral")
async def grade_oral(
    payload: GradeOralRequest, request: Request, db: Session = Depends(get_db)
) -> dict[str, Any]:
    question = db.get(Question, payload.question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="question not found")
    if question.type != "oral":
        raise HTTPException(status_code=400, detail="question is not an oral question")
    extra = question.payload or {}
    key_points = [str(point) for point in extra.get("key_points") or []]
    follow_ups = [
        dict(item) for item in extra.get("follow_ups") or [] if isinstance(item, dict)
    ]
    config = llm.resolve_config(db, _settings(request))
    messages = tutor.oral_grade_messages(
        question.stem_md, key_points, follow_ups, payload.answer
    )
    try:
        result = await tutor.structured_call(
            config,
            messages,
            tutor.GRADE_ORAL_SCHEMA,
            tutor.OralGradeResult.model_validate,
        )
    except LlmError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"{exc}。AI 助教不可用，学习与复习不受影响。",
        ) from exc
    return {
        "question_id": question.id,
        **result.model_dump(),
        "notice": tutor.AI_NOTICE,
        "model": config.model,
    }


def _study_snapshot(db: Session) -> dict[str, Any]:
    now = utcnow()
    today = local_date(now)
    cards = db.scalars(select(FsrsCard)).all()
    due_count = 0
    for card in cards:
        due_at = fsrs.as_utc(card.due_at)
        if due_at is not None and due_at <= now:
            due_count += 1
    attempts = db.scalars(select(QuestionAttempt)).all()
    questions = {q.id: q for q in db.scalars(select(Question)).all()}
    tag_stats: dict[str, list[int]] = {}
    for attempt in attempts:
        question = questions.get(attempt.question_id)
        if question is None:
            continue
        for tag in question.tags or []:
            bucket = tag_stats.setdefault(tag, [0, 0])
            bucket[0] += 1
            if attempt.correct:
                bucket[1] += 1
    weak_tags: list[dict[str, Any]] = [
        {"tag": tag, "attempts": total, "accuracy": round(correct / total * 100, 1)}
        for tag, (total, correct) in tag_stats.items()
    ]
    weak_tags.sort(key=lambda row: (row["accuracy"], -row["attempts"], str(row["tag"])))

    progress_rows = db.scalars(select(UnitProgress)).all()
    done_ids = {p.unit_id for p in progress_rows if p.status == "done"}
    units = db.scalars(select(Unit)).all()
    ordered = sorted(
        units, key=lambda u: (TRACK_ORDER.get(u.track, 9), u.stage, u.order, u.id)
    )
    next_unit = None
    for unit in ordered:
        if unit.id in done_ids:
            continue
        if all(pre in done_ids for pre in (unit.prerequisites or [])):
            next_unit = {
                "id": unit.id,
                "slug": unit.slug,
                "title": unit.title,
                "est_minutes": unit.est_minutes,
            }
            break
    week_start = today - timedelta(days=6)
    recent_attempts = [
        attempt for attempt in attempts if local_date(attempt.created_at) >= week_start
    ]
    recent_correct = sum(1 for attempt in recent_attempts if attempt.correct)
    open_mistakes = len(
        [
            m
            for m in db.scalars(select(Mistake)).all()
            if m.resolved_at is None
        ]
    )
    return {
        "date": today.isoformat(),
        "due_reviews": due_count,
        "weak_tags": weak_tags[:5],
        "next_unit": next_unit,
        "recent_7d": {
            "attempts": len(recent_attempts),
            "correct": recent_correct,
            "accuracy": round(recent_correct / len(recent_attempts) * 100, 1)
            if recent_attempts
            else 0,
        },
        "open_mistakes": open_mistakes,
    }


@router.post("/tutor/study-plan")
async def study_plan(request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    snapshot = _study_snapshot(db)
    config = llm.resolve_config(db, _settings(request))
    messages = tutor.study_plan_messages(snapshot)
    try:
        result = await tutor.structured_call(
            config,
            messages,
            tutor.STUDY_PLAN_SCHEMA,
            tutor.StudyPlanResult.model_validate,
        )
    except LlmError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"{exc}。AI 助教不可用，学习与复习不受影响。",
        ) from exc
    return {
        "date": snapshot["date"],
        "snapshot": snapshot,
        **result.model_dump(),
        "notice": tutor.AI_NOTICE,
        "model": config.model,
    }


@router.post("/tutor/study-plan/accept")
def accept_study_plan(
    payload: StudyPlanAcceptRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    if payload.date:
        try:
            day = date.fromisoformat(payload.date)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="date must be YYYY-MM-DD") from exc
    else:
        day = local_date()
    if sum(task.minutes for task in payload.tasks) > 20:
        raise HTTPException(status_code=400, detail="plan total must be <= 20 minutes")
    now = utcnow()
    created = []
    for task in payload.tasks:
        row = StudyTask(
            date=day.isoformat(),
            title=task.title,
            description=task.description,
            minutes=task.minutes,
            done=False,
            source="tutor",
            created_at=now,
        )
        db.add(row)
        db.flush()
        created.append(row)
    db.commit()
    return {
        "date": day.isoformat(),
        "tasks": [
            {
                "id": row.id,
                "date": row.date,
                "title": row.title,
                "description": row.description,
                "minutes": row.minutes,
                "done": row.done,
            }
            for row in created
        ],
        "notice": tutor.AI_NOTICE,
    }


@router.patch("/tutor/tasks/{task_id}")
def update_study_task(
    task_id: int, payload: StudyTaskUpdateRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    task = db.get(StudyTask, task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="task not found")
    task.done = payload.done
    db.add(task)
    db.commit()
    return {
        "id": task.id,
        "date": task.date,
        "title": task.title,
        "description": task.description,
        "minutes": task.minutes,
        "done": task.done,
    }
