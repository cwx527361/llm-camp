"""Local RAG index backed by SQLite FTS5 over unit and question content."""

from __future__ import annotations

import hashlib
import re
from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import delete, or_, select, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.db.models import Question, RagChunk, Unit, utcnow

CJK_RE = re.compile(r"[\u4e00-\u9fff]+")
WORD_RE = re.compile(r"[A-Za-z0-9_]+")


def tokenize_for_search(value: str) -> list[str]:
    """Build tokens suitable for FTS5: latin words + CJK bigrams."""
    lower = value.lower()
    tokens: list[str] = []
    tokens.extend(WORD_RE.findall(lower))
    for match in CJK_RE.finditer(lower):
        chars = match.group()
        if len(chars) == 1:
            tokens.append(chars)
        else:
            tokens.extend(chars[index : index + 2] for index in range(len(chars) - 1))
    return list(dict.fromkeys(tokens))


def search_text_for(value: str) -> str:
    return " ".join(tokenize_for_search(value))


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _split_long_section(content: str, max_chars: int = 900) -> list[str]:
    if len(content) <= max_chars:
        return [content]
    paragraphs = [part.strip() for part in re.split(r"\n\s*\n", content) if part.strip()]
    chunks: list[str] = []
    current = ""
    for paragraph in paragraphs:
        while len(paragraph) > max_chars:
            if current:
                chunks.append(current)
                current = ""
            chunks.append(paragraph[:max_chars])
            paragraph = paragraph[max_chars:]
        if not paragraph:
            continue
        candidate = f"{current}\n\n{paragraph}" if current else paragraph
        if len(candidate) > max_chars and current:
            chunks.append(current)
            current = paragraph
        else:
            current = candidate
    if current:
        chunks.append(current)
    return chunks or [content[:max_chars]]


def _split_markdown_sections(markdown: str) -> list[tuple[str, str]]:
    sections: list[tuple[str, str]] = []
    heading = "正文"
    buffer: list[str] = []
    for line in markdown.splitlines():
        if line.startswith("## "):
            if buffer:
                sections.append((heading, "\n".join(buffer).strip()))
                buffer = []
            heading = line[3:].strip()
        else:
            buffer.append(line)
    if buffer:
        sections.append((heading, "\n".join(buffer).strip()))
    return [(name, body) for name, body in sections if body]


def _question_content(question: Question) -> str:
    payload = question.payload or {}
    parts = [f"题目：{question.stem_md}"]
    if question.options:
        parts.append("选项：")
        for index, option in enumerate(question.options):
            parts.append(f"{chr(ord('A') + index)}. {option}")
    if question.answer is not None:
        parts.append(f"答案：{question.answer}")
    if question.explanation_md:
        parts.append(f"解析：{question.explanation_md}")
    for key_point in payload.get("key_points") or []:
        parts.append(f"要点：{key_point}")
    for follow_up in payload.get("follow_ups") or []:
        if isinstance(follow_up, dict):
            parts.append(f"追问：{follow_up.get('question', '')}")
            if follow_up.get("hit_points"):
                parts.append("追问要点：" + "；".join(map(str, follow_up["hit_points"])))
    return "\n".join(parts)


def _build_rows(db: Session, content_dir: Path) -> list[dict[str, Any]]:
    units = {unit.id: unit for unit in db.scalars(select(Unit)).all()}
    rows: list[dict[str, Any]] = []

    for unit in units.values():
        sections = _split_markdown_sections(unit.content_md)
        for heading, body in sections:
            for piece_index, piece in enumerate(_split_long_section(body)):
                content = f"# {unit.title}\n## {heading}\n{piece}"
                title = f"{unit.title} · {heading}"
                if piece_index > 0:
                    title += f"（{piece_index + 1}）"
                anchor = heading
                rows.append(
                    {
                        "source_type": "unit",
                        "source_id": unit.id,
                        "unit_id": unit.id,
                        "title": title[:240],
                        "url": f"/units/{unit.slug}",
                        "anchor": anchor,
                        "content": content,
                        "search_text": search_text_for(
                            f"{unit.title} {unit.summary} {' '.join(unit.tags)} {heading} {piece}"
                        ),
                        "content_hash": _hash(content),
                    }
                )

    questions = db.scalars(select(Question).order_by(Question.id)).all()
    for question in questions:
        content = _question_content(question)
        owner_unit = units.get(question.unit_id)
        owner_title = owner_unit.title if owner_unit else question.unit_id
        snippet = re.sub(r"\s+", " ", question.stem_md).strip()[:48]
        rows.append(
            {
                "source_type": "question",
                "source_id": question.id,
                "unit_id": question.unit_id,
                "title": f"题目 · {owner_title} · {snippet}",
                "url": f"/units/{owner_unit.slug}" if owner_unit else "/units",
                "anchor": "题目",
                "content": content,
                "search_text": search_text_for(
                    f"{question.stem_md} {question.explanation_md or ''} "
                    f"{' '.join(question.tags or [])}"
                ),
                "content_hash": _hash(content),
            }
        )

    frontier_dir = content_dir / "frontier"
    if frontier_dir.exists():
        for path in sorted(frontier_dir.glob("*.yaml")):
            try:
                item = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
            except yaml.YAMLError:
                continue
            if not isinstance(item, dict) or not item.get("id"):
                continue
            linked = item.get("linked_units") or []
            unit_id = linked[0] if linked else None
            content = "\n".join(
                [
                    f"# {item.get('title', item['id'])}",
                    str(item.get("summary", "")),
                    str(item.get("why_it_matters", "")),
                ]
            ).strip()
            rows.append(
                {
                    "source_type": "frontier",
                    "source_id": str(item["id"]),
                    "unit_id": unit_id if isinstance(unit_id, str) else None,
                    "title": str(item.get("title", item["id"]))[:240],
                    "url": "/frontier",
                    "anchor": "",
                    "content": content,
                    "search_text": search_text_for(
                        f"{content} {' '.join(item.get('tags') or [])}"
                    ),
                    "content_hash": _hash(content),
                }
            )
    return rows


def reindex_rag(db: Session, content_dir: Path) -> dict[str, Any]:
    rows = _build_rows(db, content_dir)
    existing = db.scalars(select(RagChunk).order_by(RagChunk.id)).all()
    existing_signature = sorted(
        (chunk.source_type, chunk.source_id, chunk.anchor, chunk.content_hash)
        for chunk in existing
    )
    new_signature = sorted(
        (row["source_type"], row["source_id"], row["anchor"], row["content_hash"])
        for row in rows
    )
    if existing_signature == new_signature:
        return {"chunks": len(rows), "reused": True, "updated_at": utcnow().isoformat()}

    db.execute(text("DELETE FROM rag_chunks_fts"))
    db.execute(delete(RagChunk))
    db.flush()
    now = utcnow()
    for row in rows:
        chunk = RagChunk(updated_at=now, **row)
        db.add(chunk)
        db.flush()
        db.execute(
            text(
                "INSERT INTO rag_chunks_fts (chunk_id, search_text) "
                "VALUES (:chunk_id, :search_text)"
            ),
            {"chunk_id": chunk.id, "search_text": row["search_text"]},
        )
    return {"chunks": len(rows), "reused": False, "updated_at": now.isoformat()}


def _row_to_hit(row: Any) -> dict[str, Any]:
    mapping = row._mapping
    return {
        "chunk_id": mapping["id"],
        "source_type": mapping["source_type"],
        "source_id": mapping["source_id"],
        "unit_id": mapping["unit_id"],
        "title": mapping["title"],
        "url": mapping["url"],
        "anchor": mapping["anchor"],
        "content": mapping["content"],
    }


def search_rag(
    db: Session,
    query: str,
    unit_id: str | None = None,
    limit: int = 4,
) -> list[dict[str, Any]]:
    tokens = tokenize_for_search(query)[:24]
    if not tokens:
        return []
    match_expression = " OR ".join(f'"{token}"' for token in tokens)
    sql = (
        "SELECT c.id, c.source_type, c.source_id, c.unit_id, c.title, c.url, c.anchor, "
        "c.content, bm25(rag_chunks_fts) AS rank "
        "FROM rag_chunks_fts JOIN rag_chunks c ON c.id = rag_chunks_fts.chunk_id "
        "WHERE rag_chunks_fts MATCH :match"
    )
    params: dict[str, Any] = {"match": match_expression, "limit": limit}
    if unit_id:
        sql += " AND c.unit_id = :unit_id"
        params["unit_id"] = unit_id
    sql += " ORDER BY rank LIMIT :limit"

    try:
        rows = db.execute(text(sql), params).all()
    except OperationalError:
        rows = []

    if rows:
        return [_row_to_hit(row) for row in rows]

    # Small LIKE fallback (e.g. a one-character query or unusual tokenizer input).
    stmt = select(RagChunk)
    keyword = query.strip()
    if keyword:
        stmt = stmt.where(
            or_(
                RagChunk.content.contains(keyword),
                RagChunk.title.contains(keyword),
                RagChunk.search_text.contains(keyword.lower()),
            )
        )
    if unit_id:
        stmt = stmt.where(RagChunk.unit_id == unit_id)
    fallback_rows = db.scalars(stmt.limit(limit)).all()
    return [
        {
            "chunk_id": chunk.id,
            "source_type": chunk.source_type,
            "source_id": chunk.source_id,
            "unit_id": chunk.unit_id,
            "title": chunk.title,
            "url": chunk.url,
            "anchor": chunk.anchor,
            "content": chunk.content,
        }
        for chunk in fallback_rows
    ]


def citations_from_hits(hits: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen: set[tuple[str, str]] = set()
    citations: list[dict[str, Any]] = []
    for hit in hits:
        key = (str(hit.get("source_id")), str(hit.get("anchor") or ""))
        if key in seen:
            continue
        seen.add(key)
        citations.append(
            {
                "source_type": hit.get("source_type"),
                "source_id": hit.get("source_id"),
                "title": hit.get("title"),
                "url": hit.get("url"),
                "anchor": hit.get("anchor") or "",
            }
        )
    return citations


def build_context(hits: list[dict[str, Any]]) -> str:
    blocks = []
    for index, hit in enumerate(hits, start=1):
        blocks.append(
            f"[{index}] {hit['title']}（{hit['url']}）\n{hit['content']}"
        )
    return "\n\n---\n\n".join(blocks)


def rag_stats(db: Session) -> dict[str, Any]:
    count = len(db.scalars(select(RagChunk.id)).all())
    return {"chunks": count}
