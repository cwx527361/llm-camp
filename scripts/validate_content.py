#!/usr/bin/env python3
"""Validate llm-camp content against spec 002.

Run:
    cd backend && uv run python ../scripts/validate_content.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any, Literal

import yaml
from pydantic import BaseModel, Field, ValidationError

ROOT = Path(__file__).resolve().parents[1]
CONTENT_DIR = ROOT / "content"
REQUIRED_SECTIONS = ["直觉", "数学推导", "最小代码", "对照实验", "面试追问", "前沿演进", "来源"]


class SourceRef(BaseModel):
    kind: str = "original"
    url: str = Field(min_length=1)
    license: str = Field(min_length=1)


class UnitMeta(BaseModel):
    id: str
    slug: str
    track: Literal["tool", "principle", "frontier"]
    stage: int = Field(ge=1)
    order: int = 0
    title: str
    summary: str = ""
    objectives: list[str] = Field(default_factory=list)
    prerequisites: list[str] = Field(default_factory=list)
    est_minutes: int = Field(default=30, ge=1)
    difficulty: int = Field(default=2, ge=1, le=5)
    exam_relevance: int = Field(default=3, ge=1, le=5)
    tags: list[str] = Field(default_factory=list)
    source_urls: list[str] = Field(default_factory=list)
    license: str = "MIT"
    version: int = 1


class OralFollowUp(BaseModel):
    question: str
    hit_points: list[str] = Field(default_factory=list)
    model_answer: str | None = None


class QuestionModel(BaseModel):
    id: str
    unit_id: str
    type: Literal["single", "multi", "cloze", "code", "oral"]
    stem_md: str
    explanation_md: str | None = None
    difficulty: int = Field(default=2, ge=1, le=5)
    bloom: Literal["remember", "understand", "apply", "analyze"] = "understand"
    tags: list[str] = Field(default_factory=list)
    source: SourceRef
    status: Literal["draft", "reviewed", "verified"] = "draft"
    version: int = 1
    options: list[str] | None = None
    answer: str | list[str] | None = None
    template: str | None = None
    answers: list[str] | None = None
    key_points: list[str] | None = None
    follow_ups: list[OralFollowUp] | None = None
    rubric: dict[str, Any] | None = None
    lab_id: str | None = None


def parse_front_matter(text: str) -> tuple[dict[str, Any], str]:
    if not text.startswith("---"):
        raise ValueError("missing YAML front matter")
    parts = text.split("---", 2)
    if len(parts) < 3:
        raise ValueError("unterminated YAML front matter")
    return yaml.safe_load(parts[1]) or {}, parts[2].strip()


def _has_section(body: str, name: str) -> bool:
    return re.search(rf"^##\s+{re.escape(name)}\s*$", body, flags=re.MULTILINE) is not None


def validate() -> int:
    errors: list[str] = []
    units: dict[str, UnitMeta] = {}
    bodies: dict[str, str] = {}
    unit_dir = CONTENT_DIR / "units"
    q_dir = CONTENT_DIR / "questions"

    if not unit_dir.exists():
        errors.append(f"missing content directory: {unit_dir}")
    else:
        for path in sorted(unit_dir.rglob("*.md")):
            try:
                raw_meta, body = parse_front_matter(path.read_text(encoding="utf-8"))
                meta = UnitMeta.model_validate(raw_meta)
            except (ValueError, ValidationError) as exc:
                errors.append(f"{path}: {exc}")
                continue
            if meta.id in units:
                errors.append(f"{path}: duplicated unit id {meta.id}")
            units[meta.id] = meta
            bodies[meta.id] = body

            for section in REQUIRED_SECTIONS:
                if not _has_section(body, section):
                    errors.append(f"{path}: missing section '## {section}'")
            if body.count("$") < 2:
                errors.append(f"{path}: missing math formula (KaTeX $...$)")
            if "```" not in body:
                errors.append(f"{path}: missing code block")
            if not meta.source_urls:
                errors.append(f"{path}: source_urls is empty")
            if len(body) < 1200:
                errors.append(f"{path}: body too short ({len(body)} < 1200 chars)")

    for uid, meta in units.items():
        for pre in meta.prerequisites:
            if pre not in units:
                errors.append(f"unit {uid}: unknown prerequisite {pre}")

    state: dict[str, int] = {}

    def dfs(uid: str) -> bool:
        state[uid] = 1
        for pre in units[uid].prerequisites:
            if state.get(pre) == 1:
                return False
            if state.get(pre, 0) == 0 and pre in units and not dfs(pre):
                return False
        state[uid] = 2
        return True

    for uid in units:
        if state.get(uid, 0) == 0 and not dfs(uid):
            errors.append(f"prerequisites contain a cycle involving {uid}")

    questions_by_unit: dict[str, list[QuestionModel]] = {}
    seen_qids: set[str] = set()
    if not q_dir.exists():
        errors.append(f"missing content directory: {q_dir}")
    else:
        for path in sorted(q_dir.rglob("*.json")):
            try:
                raw = json.loads(path.read_text(encoding="utf-8"))
                q = QuestionModel.model_validate(raw)
            except (json.JSONDecodeError, ValidationError) as exc:
                errors.append(f"{path}: {exc}")
                continue
            if q.id in seen_qids:
                errors.append(f"{path}: duplicated question id {q.id}")
            seen_qids.add(q.id)
            if q.unit_id not in units:
                errors.append(f"{path}: unknown unit_id {q.unit_id}")
            if q.type == "single":
                if not q.options or len(q.options) < 2:
                    errors.append(f"{path}: single question needs >=2 options")
                if not isinstance(q.answer, str) or not q.answer:
                    errors.append(f"{path}: single question needs answer letter")
            elif q.type == "multi":
                if not q.options or len(q.options) < 2:
                    errors.append(f"{path}: multi question needs >=2 options")
                if not isinstance(q.answer, list) or not q.answer:
                    errors.append(f"{path}: multi question needs answer list")
            elif q.type == "cloze":
                if not q.template or "{{1}}" not in q.template or not q.answers:
                    errors.append(f"{path}: cloze needs template with {{{{1}}}} and answers")
            elif q.type == "oral":
                if not q.key_points:
                    errors.append(f"{path}: oral question needs key_points")
                if not q.follow_ups:
                    errors.append(f"{path}: oral question needs follow_ups")
            questions_by_unit.setdefault(q.unit_id, []).append(q)

    for uid in units:
        qs = questions_by_unit.get(uid, [])
        if len(qs) < 3:
            errors.append(f"unit {uid}: needs >=3 questions, found {len(qs)}")
        if not any(q.type == "oral" and q.follow_ups for q in qs):
            errors.append(f"unit {uid}: needs >=1 oral question with follow_up chain")

    frontier_count = 0
    f_dir = CONTENT_DIR / "frontier"
    if f_dir.exists():
        for path in sorted(f_dir.glob("*.yaml")):
            try:
                item = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
            except yaml.YAMLError as exc:
                errors.append(f"{path}: {exc}")
                continue
            for key in ("id", "title", "date", "source_url", "interview_relevance", "status"):
                if key not in item:
                    errors.append(f"{path}: missing field {key}")
            for linked in item.get("linked_units", []) or []:
                if linked not in units:
                    errors.append(f"{path}: unknown linked_unit {linked}")
            frontier_count += 1

    if errors:
        print(f"❌ content validation failed ({len(errors)} errors)")
        for err in errors:
            print(f"  - {err}")
        return 1

    print(
        "✅ content validation passed: "
        f"{len(units)} units, {len(seen_qids)} questions, {frontier_count} frontier items"
    )
    return 0


if __name__ == "__main__":
    sys.exit(validate())
