from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

import yaml
from sqlalchemy.orm import Session

from app.db.models import Question, Unit


def parse_front_matter(text: str) -> tuple[dict[str, Any], str]:
    if not text.startswith("---"):
        raise ValueError("missing YAML front matter")
    parts = text.split("---", 2)
    if len(parts) < 3:
        raise ValueError("unterminated YAML front matter")
    return yaml.safe_load(parts[1]) or {}, parts[2].strip()


def _hash(obj: Any) -> str:
    payload = json.dumps(obj, ensure_ascii=False, sort_keys=True, default=str)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def sync_content(session: Session, content_dir: Path) -> dict[str, int]:
    units_dir = content_dir / "units"
    questions_dir = content_dir / "questions"
    unit_count = 0
    question_count = 0

    if units_dir.exists():
        for path in sorted(units_dir.rglob("*.md")):
            meta, body = parse_front_matter(path.read_text(encoding="utf-8"))
            unit = session.get(Unit, meta["id"]) or Unit(id=meta["id"])
            unit.slug = meta["slug"]
            unit.track = meta["track"]
            unit.stage = int(meta["stage"])
            unit.order = int(meta.get("order", 0))
            unit.title = meta["title"]
            unit.summary = meta.get("summary", "")
            unit.objectives = list(meta.get("objectives", []))
            unit.prerequisites = list(meta.get("prerequisites", []))
            unit.est_minutes = int(meta.get("est_minutes", 30))
            unit.difficulty = int(meta.get("difficulty", 2))
            unit.exam_relevance = int(meta.get("exam_relevance", 3))
            unit.tags = list(meta.get("tags", []))
            unit.source_urls = list(meta.get("source_urls", []))
            unit.license = meta.get("license", "MIT")
            unit.version = int(meta.get("version", 1))
            unit.content_md = body
            unit.content_hash = _hash({"meta": meta, "body": body})
            session.add(unit)
            unit_count += 1

    # Flush units first so question foreign keys are satisfied even when
    # sessions use autoflush=False.
    session.flush()

    if questions_dir.exists():
        base_keys = {
            "id", "unit_id", "type", "stem_md", "options", "answer",
            "explanation_md", "difficulty", "bloom", "tags", "source",
            "status", "version",
        }
        for path in sorted(questions_dir.rglob("*.json")):
            raw: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
            question = session.get(Question, raw["id"]) or Question(id=raw["id"])
            question.unit_id = raw["unit_id"]
            question.type = raw["type"]
            question.stem_md = raw["stem_md"]
            question.options = raw.get("options")
            question.answer = raw.get("answer")
            question.explanation_md = raw.get("explanation_md")
            question.difficulty = int(raw.get("difficulty", 2))
            question.bloom = raw.get("bloom", "understand")
            question.tags = list(raw.get("tags", []))
            question.source = raw.get("source", {})
            question.status = raw.get("status", "draft")
            question.version = int(raw.get("version", 1))
            question.payload = {k: v for k, v in raw.items() if k not in base_keys}
            question.content_hash = _hash(raw)
            session.add(question)
            question_count += 1

    session.commit()
    return {"units": unit_count, "questions": question_count}
