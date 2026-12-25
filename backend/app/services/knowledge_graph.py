"""Build a whole-library knowledge graph for the personal knowledge base.

The graph brings together every kind of learning asset the platform knows
about: personal notes, deep units, in-platform lessons, questions, frontier
entries, resources and the tags that cut across them. Notes are connected by
wiki links and source references; content is connected by the curriculum and
curated relationships that already exist in the database/content files.
"""

from __future__ import annotations

import re
from collections import Counter
from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.serializers import iso
from app.db.models import KnowledgeLink, KnowledgeNote, Question, Unit, utcnow
from app.services.frontier import FrontierError, load_entries
from app.services.knowledge import KnowledgeNotFoundError
from app.services.lessons import load_lessons

NODE_TYPES = (
    "note",
    "unit",
    "lesson",
    "question",
    "frontier",
    "resource",
    "tag",
    "unresolved",
)

_REF_KINDS = {
    "unit": "unit",
    "units": "unit",
    "lesson": "lesson",
    "lessons": "lesson",
    "question": "question",
    "questions": "question",
    "frontier": "frontier",
    "resource": "resource",
    "resources": "resource",
    "note": "note",
    "notes": "note",
}

_MARKDOWN_NOISE_RE = re.compile(r"[#*_`>$\\{}^]+")
_SPACE_RE = re.compile(r"\s+")


def _clean_text(value: Any) -> str:
    text = _MARKDOWN_NOISE_RE.sub(" ", str(value or ""))
    text = text.replace("\\", " ")
    return _SPACE_RE.sub(" ", text).strip()


def _short(value: Any, limit: int) -> str:
    text = _clean_text(value)
    return text if len(text) <= limit else f"{text[: limit - 1].rstrip()}…"


def _read_yaml(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except (OSError, yaml.YAMLError):
        return {}
    return data if isinstance(data, dict) else {}


def _load_frontier(content_dir: Path) -> list[dict[str, Any]]:
    try:
        entries = load_entries(content_dir)
    except FrontierError:
        return []
    return [
        entry
        for entry in entries
        if isinstance(entry, dict)
        and entry.get("id")
        and str(entry.get("status", "verified")) != "draft"
    ]


def _load_lessons_safe(content_dir: Path) -> dict[str, dict[str, Any]]:
    try:
        return load_lessons(content_dir)
    except (OSError, ValueError, yaml.YAMLError):
        return {}


class _GraphBuilder:
    def __init__(self) -> None:
        self.nodes: dict[str, dict[str, Any]] = {}
        self.edges: list[dict[str, str]] = []
        self._edge_keys: set[tuple[str, str, str]] = set()

    def add_node(
        self,
        node_id: str,
        node_type: str,
        title: str,
        *,
        label: str | None = None,
        summary: str = "",
        tags: list[str] | None = None,
        route: str | None = None,
        external_url: str | None = None,
        ref_id: str | None = None,
        meta: dict[str, Any] | None = None,
        updated_at: str | None = None,
    ) -> None:
        if node_id in self.nodes:
            return
        self.nodes[node_id] = {
            "id": node_id,
            "type": node_type,
            "title": title,
            "label": label or _short(title, 26),
            "summary": summary[:600],
            "tags": list(tags or []),
            "route": route,
            "external_url": external_url,
            "ref_id": ref_id,
            "meta": meta or {},
            "updated_at": updated_at,
        }

    def add_edge(self, source: str, target: str, relation: str) -> None:
        if source == target:
            return
        if source not in self.nodes or target not in self.nodes:
            return
        key = (source, target, relation)
        if key in self._edge_keys:
            return
        self._edge_keys.add(key)
        self.edges.append(
            {
                "id": f"e-{len(self.edges)}",
                "source": source,
                "target": target,
                "relation": relation,
            }
        )

    def add_tag_edges(self, node_id: str, tags: list[str] | None) -> None:
        seen: set[str] = set()
        for raw_tag in tags or []:
            tag = str(raw_tag).strip()
            if not tag:
                continue
            key = tag.casefold()
            if key in seen:
                continue
            seen.add(key)
            tag_id = f"tag:{key}"
            if tag_id not in self.nodes:
                self.add_node(
                    tag_id,
                    "tag",
                    f"#{tag}",
                    label=f"#{tag}",
                    ref_id=tag,
                    meta={"tag": tag},
                )
            self.add_edge(node_id, tag_id, "tagged")

    def finalize(self) -> dict[str, Any]:
        degree: Counter[str] = Counter()
        for edge in self.edges:
            degree[edge["source"]] += 1
            degree[edge["target"]] += 1

        # A tag is a hub only when it connects at least two knowledge items.
        # Singleton tags add noise without adding a relationship.
        kept_ids = {
            node_id
            for node_id, node in self.nodes.items()
            if node["type"] != "tag" or degree.get(node_id, 0) >= 2
        }
        edges = [
            edge
            for edge in self.edges
            if edge["source"] in kept_ids and edge["target"] in kept_ids
        ]
        degree = Counter()
        for edge in edges:
            degree[edge["source"]] += 1
            degree[edge["target"]] += 1
        nodes = sorted(
            (node for node_id, node in self.nodes.items() if node_id in kept_ids),
            key=lambda item: (NODE_TYPES.index(item["type"]), item["label"].casefold()),
        )
        for node in nodes:
            node["degree"] = degree.get(node["id"], 0)
            if node["type"] == "tag":
                node["summary"] = f"关联 {node['degree']} 个知识点"
        by_type = Counter(node["type"] for node in nodes)
        return {
            "version": 1,
            "generated_at": iso(utcnow()),
            "nodes": nodes,
            "edges": edges,
            "stats": {
                "nodes": len(nodes),
                "edges": len(edges),
                "by_type": {node_type: by_type.get(node_type, 0) for node_type in NODE_TYPES},
                "isolated": sum(1 for node in nodes if node["degree"] == 0),
            },
        }


def build_knowledge_graph(db: Session, content_dir: Path) -> dict[str, Any]:
    """Assemble nodes and edges across notes and all platform knowledge."""
    graph = _GraphBuilder()

    units = list(db.scalars(select(Unit).order_by(Unit.track, Unit.stage, Unit.order)).all())
    questions = list(db.scalars(select(Question).order_by(Question.unit_id, Question.id)).all())
    notes = list(db.scalars(select(KnowledgeNote).order_by(KnowledgeNote.title)).all())
    note_links = list(db.scalars(select(KnowledgeLink).order_by(KnowledgeLink.id)).all())

    # ── Units ────────────────────────────────────────────────────────────
    unit_alias: dict[str, str] = {}
    unit_route: dict[str, str] = {}
    for unit in units:
        node_id = f"unit:{unit.id}"
        graph.add_node(
            node_id,
            "unit",
            unit.title,
            summary=unit.summary,
            tags=list(unit.tags or []),
            route=f"/units/{unit.slug}",
            ref_id=unit.id,
            meta={
                "track": unit.track,
                "stage": unit.stage,
                "minutes": unit.est_minutes,
                "difficulty": unit.difficulty,
                "slug": unit.slug,
            },
            updated_at=iso(unit.updated_at),
        )
        unit_alias[unit.id.casefold()] = node_id
        unit_alias[unit.slug.casefold()] = node_id
        unit_alias[unit.title.casefold()] = node_id
        unit_route[unit.id] = f"/units/{unit.slug}"

    for unit in units:
        source_id = f"unit:{unit.id}"
        for prereq in unit.prerequisites or []:
            target_id = unit_alias.get(str(prereq).casefold())
            if target_id:
                graph.add_edge(source_id, target_id, "prerequisite")
        graph.add_tag_edges(source_id, unit.tags)

    # ── Questions ────────────────────────────────────────────────────────
    for question in questions:
        node_id = f"question:{question.id}"
        stem = _clean_text(question.stem_md)
        graph.add_node(
            node_id,
            "question",
            stem[:160] or question.id,
            label=_short(question.stem_md, 28) or question.id,
            summary=stem,
            tags=list(question.tags or []),
            route=unit_route.get(question.unit_id),
            ref_id=question.id,
            meta={
                "question_type": question.type,
                "difficulty": question.difficulty,
                "unit_id": question.unit_id,
            },
        )
        unit_node = unit_alias.get(question.unit_id.casefold())
        if unit_node:
            graph.add_edge(unit_node, node_id, "has_question")
        graph.add_tag_edges(node_id, question.tags)

    # ── Lessons / resources / curriculum ─────────────────────────────────
    curriculum = _read_yaml(content_dir / "curriculum.yaml")
    resources_raw = _read_yaml(content_dir / "resources.yaml").get("resources") or []
    resources = [item for item in resources_raw if isinstance(item, dict) and item.get("id")]
    resource_by_id = {str(item["id"]): item for item in resources}

    for resource in resources:
        rid = str(resource["id"])
        node_id = f"resource:{rid}"
        graph.add_node(
            node_id,
            "resource",
            str(resource.get("title") or rid),
            summary=str(resource.get("why") or ""),
            tags=[str(item) for item in (resource.get("tags") or [])],
            route="/resources",
            external_url=str(resource.get("url") or "") or None,
            ref_id=rid,
            meta={
                "kind": resource.get("kind", ""),
                "language": resource.get("language", ""),
                "license": resource.get("license", ""),
            },
        )
        graph.add_tag_edges(node_id, [str(item) for item in (resource.get("tags") or [])])

    lessons = _load_lessons_safe(content_dir)
    for lesson_id, lesson in lessons.items():
        node_id = f"lesson:{lesson_id}"
        graph.add_node(
            node_id,
            "lesson",
            str(lesson.get("title") or lesson_id),
            summary=str(lesson.get("summary") or ""),
            route=f"/lessons/{lesson_id}",
            ref_id=lesson_id,
            meta={
                "minutes": lesson.get("est_minutes", 20),
                "module_id": lesson.get("module_id", lesson_id),
            },
        )

    module_seen: set[str] = set()
    for stage in curriculum.get("stages") or []:
        if not isinstance(stage, dict):
            continue
        for module in stage.get("modules") or []:
            if not isinstance(module, dict):
                continue
            module_id = str(module.get("id") or "")
            if not module_id or module_id in module_seen:
                continue
            module_seen.add(module_id)
            resource_ids = [str(rid) for rid in (module.get("resource_ids") or [])]
            unit_ids = [str(uid) for uid in (module.get("unit_ids") or [])]
            module_lesson_id: str | None = module_id if module_id in lessons else None

            for rid in resource_ids:
                if rid not in resource_by_id:
                    continue
                if module_lesson_id:
                    graph.add_edge(
                        f"lesson:{module_lesson_id}", f"resource:{rid}", "uses_resource"
                    )
                for uid in unit_ids:
                    unit_node = unit_alias.get(uid.casefold())
                    if unit_node:
                        graph.add_edge(f"resource:{rid}", unit_node, "supports_unit")
            if module_lesson_id:
                for uid in unit_ids:
                    unit_node = unit_alias.get(uid.casefold())
                    if unit_node:
                        graph.add_edge(
                            f"lesson:{module_lesson_id}", unit_node, "covers_unit"
                        )

    for lesson_id, lesson in lessons.items():
        for rid in lesson.get("source_ids") or []:
            rid_text = str(rid)
            if rid_text in resource_by_id:
                graph.add_edge(f"lesson:{lesson_id}", f"resource:{rid_text}", "uses_resource")

    # ── Frontier entries ─────────────────────────────────────────────────
    for entry in _load_frontier(content_dir):
        entry_id = str(entry["id"])
        node_id = f"frontier:{entry_id}"
        summary = str(entry.get("summary") or entry.get("why_it_matters") or "")
        graph.add_node(
            node_id,
            "frontier",
            str(entry.get("title") or entry_id),
            summary=summary,
            tags=[str(item) for item in (entry.get("tags") or [])],
            route="/frontier",
            external_url=str(entry.get("source_url") or "") or None,
            ref_id=entry_id,
            meta={
                "category": entry.get("category", ""),
                "date": entry.get("date", ""),
                "interview_relevance": entry.get("interview_relevance", 3),
            },
        )
        for uid in entry.get("linked_units") or []:
            unit_node = unit_alias.get(str(uid).casefold())
            if unit_node:
                graph.add_edge(node_id, unit_node, "linked_unit")
        graph.add_tag_edges(node_id, [str(item) for item in (entry.get("tags") or [])])

    # ── Personal notes ───────────────────────────────────────────────────
    note_alias: dict[str, str] = {}
    for note in notes:
        node_id = f"note:{note.id}"
        excerpt = " ".join(note.content_md.split())[:180]
        graph.add_node(
            node_id,
            "note",
            note.title,
            summary=excerpt,
            tags=list(note.tags or []),
            route=f"/knowledge?note={note.id}",
            ref_id=note.id,
            meta={"source_refs": list(note.source_refs or [])},
            updated_at=iso(note.updated_at),
        )
        note_alias[note.id.casefold()] = node_id
        note_alias[note.title.casefold()] = node_id
        graph.add_tag_edges(node_id, [str(item) for item in (note.tags or [])])

    # All-searchable targets for note source_refs such as `unit:attn-01-softmax`.
    target_aliases: dict[str, dict[str, str]] = {
        "unit": unit_alias,
        "note": note_alias,
        "lesson": {lid.casefold(): f"lesson:{lid}" for lid in lessons},
        "resource": {rid.casefold(): f"resource:{rid}" for rid in resource_by_id},
        "question": {q.id.casefold(): f"question:{q.id}" for q in questions},
        "frontier": {
            str(entry["id"]).casefold(): f"frontier:{entry['id']}"
            for entry in _load_frontier(content_dir)
        },
    }
    for note in notes:
        node_id = f"note:{note.id}"
        for raw_ref in note.source_refs or []:
            text = str(raw_ref).strip()
            if not text:
                continue
            kind, _, target = text.partition(":")
            if not target:
                target = text
                kind = ""
            target_id = None
            node_kind = _REF_KINDS.get(kind.strip().casefold())
            if node_kind:
                target_id = target_aliases[node_kind].get(target.strip().casefold())
            if not node_kind:
                for aliases in target_aliases.values():
                    target_id = aliases.get(target.strip().casefold())
                    if target_id:
                        break
            if target_id:
                graph.add_edge(node_id, target_id, "reference")

    # ── Wiki links between notes (plus unresolved ghosts) ────────────────
    for link in note_links:
        source_id = f"note:{link.from_note_id}"
        if source_id not in graph.nodes:
            continue
        if link.to_note_id and f"note:{link.to_note_id}" in graph.nodes:
            graph.add_edge(source_id, f"note:{link.to_note_id}", "wiki_link")
        else:
            raw_title = str(link.raw_title or "").strip()
            if not raw_title:
                continue
            ghost_id = f"unresolved:{raw_title.casefold()}"
            if ghost_id not in graph.nodes:
                graph.add_node(
                    ghost_id,
                    "unresolved",
                    raw_title,
                    label=_short(raw_title, 24),
                    summary="有笔记引用了这个标题，但还没有同名笔记。创建后会自动形成双向链接。",
                    meta={"raw_title": raw_title},
                )
            graph.add_edge(source_id, ghost_id, "unresolved_link")

    return graph.finalize()



def _question_markdown(question: Question) -> str:
    lines: list[str] = [question.stem_md.strip()]
    options = list(question.options or [])
    if options:
        lines.extend(["", "### 选项", ""])
        for index, option in enumerate(options):
            letter = chr(ord("A") + index)
            lines.append(f"- **{letter}.** {option}")
    answer = question.answer
    if isinstance(answer, list):
        answer_text = "、".join(str(item) for item in answer)
    elif answer is not None:
        answer_text = str(answer)
    else:
        answer_text = ""
    if answer_text:
        lines.extend(["", "### 参考答案", "", answer_text])
    if question.explanation_md:
        lines.extend(["", "### 解析", "", question.explanation_md.strip()])
    payload = question.payload or {}
    key_points = payload.get("key_points") if isinstance(payload, dict) else None
    if isinstance(key_points, list) and key_points:
        lines.extend(["", "### 参考要点", ""])
        lines.extend(f"- {item}" for item in key_points)
    follow_ups = payload.get("follow_ups") if isinstance(payload, dict) else None
    if isinstance(follow_ups, list) and follow_ups:
        lines.extend(["", "### 可能追问", ""])
        for item in follow_ups:
            if isinstance(item, dict) and item.get("question"):
                lines.append(f"- {item['question']}")
    return "\n".join(lines).strip()


def _frontier_markdown(entry: dict[str, Any]) -> str:
    lines: list[str] = []
    summary = str(entry.get("summary") or "").strip()
    if summary:
        lines.append(summary)
    why = str(entry.get("why_it_matters") or "").strip()
    if why:
        lines.extend(["", "### 为什么重要", "", why])
    angle = str(entry.get("interview_angle") or "").strip()
    if angle:
        lines.extend(["", "### 面试视角", "", angle])
    source_url = str(entry.get("source_url") or "").strip()
    if source_url:
        lines.extend(["", "### 来源", "", f"- [原文链接]({source_url})"])
    for extra in entry.get("additional_sources") or []:
        if str(extra).strip():
            lines.append(f"- [延伸阅读]({extra})")
    return "\n".join(lines).strip()


def _resource_markdown(resource: dict[str, Any]) -> str:
    lines: list[str] = []
    why = str(resource.get("why") or "").strip()
    if why:
        lines.append(why)
    lines.extend(["", "### 资源信息", ""])
    kind = resource.get("kind")
    if kind:
        lines.append(f"- 类型：{kind}")
    language = resource.get("language")
    if language:
        lines.append(f"- 语言：{language}")
    license_name = resource.get("license")
    if license_name:
        lines.append(f"- 许可：{license_name}")
    url = str(resource.get("url") or "").strip()
    if url:
        lines.append(f"- [访问资源]({url})")
    return "\n".join(lines).strip()


def get_node_preview(
    db: Session, content_dir: Path, node_id: str
) -> dict[str, Any]:
    """Return the full readable preview for one graph node."""
    prefix, _, ref = node_id.partition(":")
    if not ref:
        raise KnowledgeNotFoundError(f"node not found: {node_id}")
    node_type = prefix
    title = ""
    summary = ""
    content_md = ""
    tags: list[str] = []
    meta: dict[str, Any] = {}
    route: str | None = None
    external_url: str | None = None

    if node_type == "note":
        note = db.get(KnowledgeNote, ref)
        if note is None:
            raise KnowledgeNotFoundError(f"note not found: {node_id}")
        title = note.title
        summary = " ".join(note.content_md.split())[:180]
        content_md = note.content_md
        tags = list(note.tags or [])
        meta = {"source_refs": list(note.source_refs or []), "note_id": note.id}
        route = f"/knowledge?note={note.id}"

    elif node_type == "unit":
        unit = db.get(Unit, ref) or db.scalar(select(Unit).where(Unit.slug == ref))
        if unit is None:
            raise KnowledgeNotFoundError(f"unit not found: {node_id}")
        title = unit.title
        summary = unit.summary
        content_md = unit.content_md
        tags = list(unit.tags or [])
        meta = {
            "track": unit.track,
            "stage": unit.stage,
            "minutes": unit.est_minutes,
            "difficulty": unit.difficulty,
            "exam_relevance": unit.exam_relevance,
            "slug": unit.slug,
        }
        route = f"/units/{unit.slug}"

    elif node_type == "lesson":
        lessons = _load_lessons_safe(content_dir)
        lesson = lessons.get(ref)
        if lesson is None:
            lesson = next((item for item in lessons.values() if item.get("id") == ref), None)
        if lesson is None:
            raise KnowledgeNotFoundError(f"lesson not found: {node_id}")
        title = str(lesson.get("title") or ref)
        summary = str(lesson.get("summary") or "")
        content_md = str(lesson.get("content_md") or "")
        meta = {
            "minutes": lesson.get("est_minutes", 20),
            "module_id": lesson.get("module_id", ref),
        }
        route = f"/lessons/{ref}"

    elif node_type == "question":
        question = db.get(Question, ref)
        if question is None:
            raise KnowledgeNotFoundError(f"question not found: {node_id}")
        title = _clean_text(question.stem_md)[:160] or question.id
        summary = f"{question.type} · 难度 {question.difficulty}/5"
        content_md = _question_markdown(question)
        tags = list(question.tags or [])
        unit = db.get(Unit, question.unit_id)
        meta = {
            "question_type": question.type,
            "difficulty": question.difficulty,
            "unit_id": question.unit_id,
            "unit_title": unit.title if unit else "",
        }
        route = f"/units/{unit.slug}" if unit else None

    elif node_type == "frontier":
        entry = next(
            (item for item in _load_frontier(content_dir) if str(item.get("id")) == ref),
            None,
        )
        if entry is None:
            raise KnowledgeNotFoundError(f"frontier entry not found: {node_id}")
        title = str(entry.get("title") or ref)
        summary = str(entry.get("summary") or "")
        content_md = _frontier_markdown(entry)
        tags = [str(item) for item in (entry.get("tags") or [])]
        meta = {
            "category": entry.get("category", ""),
            "date": entry.get("date", ""),
            "interview_relevance": entry.get("interview_relevance", 3),
            "source_type": entry.get("source_type", ""),
        }
        route = "/frontier"
        external_url = str(entry.get("source_url") or "") or None

    elif node_type == "resource":
        resources = _read_yaml(content_dir / "resources.yaml").get("resources") or []
        resource = next(
            (item for item in resources if isinstance(item, dict) and str(item.get("id")) == ref),
            None,
        )
        if resource is None:
            raise KnowledgeNotFoundError(f"resource not found: {node_id}")
        title = str(resource.get("title") or ref)
        summary = str(resource.get("why") or "")
        content_md = _resource_markdown(resource)
        tags = [str(item) for item in (resource.get("tags") or [])]
        meta = {
            "kind": resource.get("kind", ""),
            "language": resource.get("language", ""),
            "license": resource.get("license", ""),
        }
        route = "/resources"
        external_url = str(resource.get("url") or "") or None

    elif node_type == "tag":
        title = f"#{ref}"
        summary = "围绕这个标签自动连接的知识点。"
        meta = {"tag": ref}

    elif node_type == "unresolved":
        title = ref
        summary = "有笔记引用了这个标题，但还没有同名笔记。"
        meta = {"raw_title": ref}

    else:
        raise KnowledgeNotFoundError(f"node not found: {node_id}")

    plain = " ".join(content_md.split())
    word_count = len(plain)
    return {
        "id": node_id,
        "type": node_type,
        "title": title,
        "summary": summary,
        "content_md": content_md,
        "tags": tags,
        "meta": meta,
        "route": route,
        "external_url": external_url,
        "word_count": word_count,
        "reading_minutes": max(1, round(word_count / 400)) if word_count else 0,
    }
