"""AI companion (陪学) context selection and prompt building."""

from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import RagChunk, Unit
from app.services import rag

PREFERRED_SECTIONS = ("直觉", "数学推导", "最小代码", "对照实验", "面试追问", "前沿演进")


def sections_from_markdown(markdown: str) -> list[str]:
    return [
        line[3:].strip()
        for line in markdown.splitlines()
        if line.startswith("## ") and line[3:].strip()
    ]


def _chunk_hit(chunk: RagChunk) -> dict[str, Any]:
    return {
        "chunk_id": chunk.id,
        "source_type": chunk.source_type,
        "source_id": chunk.source_id,
        "unit_id": chunk.unit_id,
        "title": chunk.title,
        "url": chunk.url,
        "anchor": chunk.anchor,
        "content": chunk.content,
    }


def _section_body(markdown: str, section: str) -> str:
    marker = f"## {section}"
    collected: list[str] = []
    active = False
    for line in markdown.splitlines():
        if line.startswith("## "):
            if active:
                break
            active = line.strip() == marker
            continue
        if active:
            collected.append(line)
    return "\n".join(collected).strip()


def _fallback_hit(unit: Unit, section: str | None = None) -> dict[str, Any]:
    if section:
        body = _section_body(unit.content_md, section) or unit.summary
        content = f"# {unit.title}\n## {section}\n{body}"
        anchor = section
        title = f"{unit.title} · {section}"
    else:
        content = unit.content_md[:8000] or f"# {unit.title}\n{unit.summary}"
        anchor = ""
        title = f"{unit.title} · 正文"
    return {
        "chunk_id": 0,
        "source_type": "unit",
        "source_id": unit.id,
        "unit_id": unit.id,
        "title": title,
        "url": f"/units/{unit.slug}",
        "anchor": anchor,
        "content": content,
    }


def _overview_hits(
    unit_chunks: list[RagChunk],
    by_anchor: dict[str, list[RagChunk]],
    limit: int,
    preferred_section: str | None = None,
) -> list[dict[str, Any]]:
    ordered_anchors: list[str] = []
    if preferred_section and preferred_section in by_anchor:
        ordered_anchors.append(preferred_section)
    ordered_anchors.extend(PREFERRED_SECTIONS)
    ordered_anchors.extend(by_anchor.keys())
    hits: list[dict[str, Any]] = []
    seen_anchors: set[str] = set()
    for anchor in ordered_anchors:
        if anchor in seen_anchors:
            continue
        seen_anchors.add(anchor)
        chunks = by_anchor.get(anchor) or []
        if chunks:
            hits.append(_chunk_hit(chunks[0]))
        if len(hits) >= limit:
            break
    if not hits:
        hits = [_chunk_hit(chunk) for chunk in unit_chunks[:limit]]
    return hits[:limit]


def select_hits(
    db: Session,
    unit: Unit,
    *,
    intent: str,
    message: str | None = None,
    section: str | None = None,
    limit: int = 6,
) -> list[dict[str, Any]]:
    unit_chunks = list(
        db.scalars(
            select(RagChunk)
            .where(RagChunk.unit_id == unit.id, RagChunk.source_type == "unit")
            .order_by(RagChunk.id)
        ).all()
    )
    by_anchor: dict[str, list[RagChunk]] = {}
    for chunk in unit_chunks:
        by_anchor.setdefault(chunk.anchor or "正文", []).append(chunk)

    if not unit_chunks:
        return [_fallback_hit(unit, section)]

    if intent == "explain":
        if section:
            section_chunks = by_anchor.get(section) or []
            if section_chunks:
                return [_chunk_hit(chunk) for chunk in section_chunks[:limit]]
            hits = rag.search_rag(db, f"{unit.title} {section}", unit_id=unit.id, limit=limit)
            if hits:
                return hits
            return [_fallback_hit(unit, section)]
        return _overview_hits(unit_chunks, by_anchor, limit)

    hits = rag.search_rag(db, message or "", unit_id=unit.id, limit=limit)
    if not hits:
        return _overview_hits(unit_chunks, by_anchor, limit, section)

    if not any(hit.get("source_type") == "unit" for hit in hits):
        anchor = section or next(iter(by_anchor), "正文")
        section_chunk = (by_anchor.get(anchor) or unit_chunks)[0]
        hits = [_chunk_hit(section_chunk), *hits][:limit]
    return hits[:limit]


def system_prompt(unit: Unit, section: str | None, hits: list[dict[str, Any]]) -> str:
    focus = f"「{section}」这一节" if section else "整章内容"
    return (
        "你是 llm-camp 的「AI 陪学老师」，正在陪用户学习单元"
        f"《{unit.title}》。当前聚焦：{focus}。\n"
        "教学规则：\n"
        "1. 只能依据下方【本章检索上下文】陈述事实，不要使用上下文之外的知识补写事实；"
        "上下文不足时，明确写「本章内容中没有找到依据」。\n"
        "2. 用引导式讲解：先用一句话或类比建立直觉，再分步解释推导/代码/实验，"
        "指出一个常见误区，并在讲解末尾提出一个检查理解的小问题。\n"
        "3. 使用上下文中的观点或公式时，在相关句后标注引用编号，如 [1]、[2]。\n"
        "4. 回答要清晰、克制，不要一次输出过多无关内容；用户追问时先直接回答，再补充原因。\n\n"
        f"【本章检索上下文】\n{rag.build_context(hits)}"
    )


def explanation_request(unit: Unit, section: str | None) -> str:
    if section:
        return (
            f"请讲解本单元《{unit.title}》的「{section}」这一节。"
            "请按“解决什么问题 → 直觉/关键步骤 → 最小例子或代码（如相关）→ "
            "常见误区 → 检查理解的问题”来讲解。"
        )
    return (
        f"请带我通览本单元《{unit.title}》。"
        "请按“本章要解决什么问题 → 核心直觉与关键推导 → 最小代码或对照实验重点 → "
        "常见误区 → 检查理解的问题”来讲解。"
    )


def build_messages(
    unit: Unit,
    *,
    intent: str,
    section: str | None,
    message: str | None,
    hits: list[dict[str, Any]],
    history: list[dict[str, str]],
) -> list[dict[str, str]]:
    user_prompt = explanation_request(unit, section) if intent == "explain" else str(message or "")
    return [
        {"role": "system", "content": system_prompt(unit, section, hits)},
        *history,
        {"role": "user", "content": user_prompt},
    ]
