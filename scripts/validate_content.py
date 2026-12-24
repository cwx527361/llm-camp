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

ALLOWED_ICON_NAMES = {
    "core", "sprout", "bot", "network", "database", "project", "layers",
    "compass", "map", "book", "flask", "chat", "sparkles", "spark", "check",
    "check-circle", "x", "x-circle", "alert", "lock", "star", "star-filled",
    "flame", "trophy", "terminal", "checkbox", "checkbox-checked", "blocks",
    "cpu", "gauge", "target", "zap", "home", "dashboard", "settings", "sun",
    "moon", "chevron-down", "search", "play", "upload",
}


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


class ResourceModel(BaseModel):
    id: str
    title: str
    url: str = Field(pattern=r"^https?://")
    kind: str
    language: str
    license: str
    why: str
    tags: list[str] = Field(default_factory=list)


class PracticeModel(BaseModel):
    title: str
    source: str
    steps: list[str] = Field(min_length=1)
    acceptance: str


class ModuleModel(BaseModel):
    id: str
    kind: Literal["core", "practice", "capstone"]
    title: str
    summary: str
    est_minutes: int = Field(ge=15)
    unit_ids: list[str] = Field(default_factory=list)
    resource_ids: list[str] = Field(default_factory=list)
    outcomes: list[str] = Field(min_length=1)
    practice: PracticeModel


class StageModel(BaseModel):
    id: str
    order: int = Field(ge=1)
    icon: str = ""
    title: str
    short_title: str
    goal: str
    outcomes: list[str] = Field(min_length=1)
    est_weeks: float = Field(gt=0)
    modules: list[ModuleModel] = Field(min_length=1)


class CurriculumModel(BaseModel):
    version: int = 1
    updated_at: str
    title: str
    subtitle: str
    estimated_weeks: int = Field(ge=1)
    how_to_use: list[str] = Field(min_length=1)
    stages: list[StageModel] = Field(min_length=1)


class PlanWeekModel(BaseModel):
    week: int = Field(ge=1)
    stage_id: str
    title: str
    focus: str
    unit_ids: list[str] = Field(default_factory=list)
    resource_ids: list[str] = Field(default_factory=list)
    lesson_ids: list[str] = Field(default_factory=list)
    practice: str
    checkpoint: str


class StudyPlanModel(BaseModel):
    id: str
    title: str
    description: str
    weeks: list[PlanWeekModel] = Field(min_length=1)


class PlansFileModel(BaseModel):
    version: int = 2
    updated_at: str
    default: str
    plans: list[StudyPlanModel] = Field(min_length=1)


class LessonMetaModel(BaseModel):
    id: str
    module_id: str
    title: str
    summary: str
    est_minutes: int = Field(ge=10)
    objectives: list[str] = Field(min_length=1)
    source_ids: list[str] = Field(default_factory=list)
    version: int = 1


class LaneModel(BaseModel):
    summary: str = Field(min_length=1)
    outcomes: list[str] = Field(min_length=1)


class SpaceLanesModel(BaseModel):
    theory: LaneModel
    lab: LaneModel
    engineering: LaneModel


class SpaceModel(BaseModel):
    id: str
    kind: Literal["bridge", "core", "domain", "crosscutting"]
    name: str
    icon: str = ""
    order: int = Field(ge=0)
    status: Literal["active", "planned"]
    tagline: str
    goal: str
    audience: str = ""
    estimated_weeks: float = Field(gt=0)
    prerequisites: list[str] = Field(default_factory=list)
    related_spaces: list[str] = Field(default_factory=list)
    outcomes: list[str] = Field(min_length=1)
    lanes: SpaceLanesModel
    toolkit_refs: list[str] = Field(default_factory=list)
    curriculum_source: str | None = None


class FrameworkModel(BaseModel):
    id: str
    name: str
    kind: str
    summary: str
    official_url: str = Field(pattern=r"^https?://")
    used_by_spaces: list[str] = Field(default_factory=list)


class LaneInfoModel(BaseModel):
    code: str
    name: str
    question: str
    description: str


class MasteryLevelModel(BaseModel):
    key: str
    label: str
    description: str


class SpacesMetaModel(BaseModel):
    version: int = 1
    updated_at: str
    lanes: dict[str, LaneInfoModel]
    framework_lane: LaneInfoModel
    mastery_levels: list[MasteryLevelModel] = Field(min_length=1)
    newbie_mode: list[str] = Field(min_length=1)


class FollowUpModel(BaseModel):
    question: str
    hit_points: list[str] = Field(default_factory=list)


class InterviewPresetModel(BaseModel):
    id: str
    title: str
    prompt_md: str
    difficulty: int = Field(ge=1, le=5)
    time_limit_sec: int = Field(ge=30)
    tags: list[str] = Field(default_factory=list)
    linked_units: list[str] = Field(min_length=1)
    key_points: list[str] = Field(min_length=1)
    follow_ups: list[FollowUpModel] = Field(min_length=2)
    rubric_hint: str = ""


class InterviewModeModel(BaseModel):
    id: str
    name: str
    icon: str = "spark"
    description: str
    outcome: str = ""
    item_count: int = Field(ge=1)
    time_per_item_sec: int = Field(ge=10)
    duration_minutes: int = Field(ge=1)


class InterviewsFileModel(BaseModel):
    version: int = 1
    updated_at: str
    modes: list[InterviewModeModel] = Field(min_length=1)
    items: dict[str, list[InterviewPresetModel]]


class FrontierEntryModel(BaseModel):
    id: str
    title: str
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    category: Literal[
        "architecture", "training", "inference", "agent", "eval", "safety", "data"
    ]
    source_type: Literal["paper", "tech_report", "blog", "release"]
    source_url: str = Field(pattern=r"^https?://")
    additional_sources: list[str] = Field(default_factory=list)
    summary: str
    why_it_matters: str
    interview_angle: str
    interview_relevance: int = Field(ge=1, le=5)
    linked_units: list[str] = Field(min_length=1)
    tags: list[str] = Field(default_factory=list)
    status: Literal["draft", "verified", "deprecated"]
    verified_at: str | None = None
    added_by: str = ""


class FrontierFileModel(BaseModel):
    version: int = 1
    updated_at: str
    entries: list[FrontierEntryModel]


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

    resource_ids: set[str] = set()
    resource_path = CONTENT_DIR / "resources.yaml"
    if not resource_path.exists():
        errors.append(f"missing resource registry: {resource_path}")
    else:
        try:
            raw_resources = yaml.safe_load(resource_path.read_text(encoding="utf-8")) or {}
            resources = raw_resources.get("resources") or []
            if not isinstance(resources, list) or not resources:
                errors.append(f"{resource_path}: resources must be a non-empty list")
            for item in resources:
                try:
                    resource = ResourceModel.model_validate(item)
                except ValidationError as exc:
                    errors.append(f"{resource_path}: {exc}")
                    continue
                if resource.id in resource_ids:
                    errors.append(f"{resource_path}: duplicated resource id {resource.id}")
                resource_ids.add(resource.id)
        except yaml.YAMLError as exc:
            errors.append(f"{resource_path}: {exc}")

    module_ids: set[str] = set()
    lesson_ids: set[str] = set()
    lesson_modules: set[str] = set()
    lesson_count = 0
    stage_ids: set[str] = set()
    mapped_units: dict[str, int] = {}
    module_count = 0
    stage_count = 0
    curriculum_path = CONTENT_DIR / "curriculum.yaml"
    if not curriculum_path.exists():
        errors.append(f"missing curriculum map: {curriculum_path}")
    else:
        try:
            curriculum = CurriculumModel.model_validate(
                yaml.safe_load(curriculum_path.read_text(encoding="utf-8")) or {}
            )
            stage_count = len(curriculum.stages)
            for stage in curriculum.stages:
                if stage.id in stage_ids:
                    errors.append(f"{curriculum_path}: duplicated stage id {stage.id}")
                if stage.icon and stage.icon not in ALLOWED_ICON_NAMES:
                    errors.append(
                        f"{curriculum_path}: stage {stage.id} uses unknown icon {stage.icon!r}"
                    )
                stage_ids.add(stage.id)
                for module in stage.modules:
                    module_count += 1
                    if module.id in module_ids:
                        errors.append(f"{curriculum_path}: duplicated module id {module.id}")
                    module_ids.add(module.id)
                    if not module.unit_ids and not module.resource_ids:
                        errors.append(
                            f"{curriculum_path}: module {module.id} has neither units nor resources"
                        )
                    for uid in module.unit_ids:
                        if uid not in units:
                            errors.append(
                                f"{curriculum_path}: module {module.id} references unknown unit {uid}"
                            )
                        mapped_units[uid] = mapped_units.get(uid, 0) + 1
                    for rid in module.resource_ids:
                        if resource_ids and rid not in resource_ids:
                            errors.append(
                                f"{curriculum_path}: module {module.id} references unknown resource {rid}"
                            )
        except (yaml.YAMLError, ValidationError) as exc:
            errors.append(f"{curriculum_path}: {exc}")

    lesson_dir = CONTENT_DIR / "lessons"
    if lesson_dir.exists():
        for path in sorted(lesson_dir.glob("*.md")):
            try:
                raw_meta, body = parse_front_matter(path.read_text(encoding="utf-8"))
                lesson = LessonMetaModel.model_validate(raw_meta)
            except (ValueError, ValidationError) as exc:
                errors.append(f"{path}: {exc}")
                continue
            lesson_count += 1
            if lesson.id in lesson_ids:
                errors.append(f"{path}: duplicated lesson id {lesson.id}")
            lesson_ids.add(lesson.id)
            if lesson.module_id in lesson_modules:
                errors.append(f"{path}: duplicated lesson for module {lesson.module_id}")
            lesson_modules.add(lesson.module_id)
            if lesson.module_id not in module_ids:
                errors.append(f"{path}: lesson references unknown module {lesson.module_id}")
            for rid in lesson.source_ids:
                if resource_ids and rid not in resource_ids:
                    errors.append(f"{path}: lesson references unknown resource {rid}")
            if len(body) < 1200:
                errors.append(f"{path}: lesson body too short ({len(body)} < 1200 chars)")
            if "```" not in body:
                errors.append(f"{path}: lesson missing runnable code/example block")
            if "## 自测与参考答案" not in body:
                errors.append(f"{path}: lesson missing '## 自测与参考答案'")
            if "## 延伸阅读" not in body:
                errors.append(f"{path}: lesson missing '## 延伸阅读'")

    if curriculum_path.exists():
        try:
            curriculum_for_lessons = CurriculumModel.model_validate(
                yaml.safe_load(curriculum_path.read_text(encoding="utf-8")) or {}
            )
            for stage in curriculum_for_lessons.stages:
                for module in stage.modules:
                    if not module.unit_ids and module.id not in lesson_modules:
                        errors.append(
                            f"{lesson_dir}: module {module.id} has neither local units "
                            "nor an in-platform lesson"
                        )
        except (yaml.YAMLError, ValidationError):
            # Already reported when validating curriculum.yaml above.
            pass

    if units:
        for uid in sorted(set(units) - set(mapped_units)):
            errors.append(f"{curriculum_path}: unit {uid} is not mapped to any curriculum module")
        for uid, count in mapped_units.items():
            if uid in units and count > 1:
                errors.append(f"{curriculum_path}: unit {uid} is mapped {count} times")

    plan_count = 0
    plan_path = CONTENT_DIR / "plan.yaml"
    if not plan_path.exists():
        errors.append(f"missing study plan: {plan_path}")
    else:
        try:
            plans_file = PlansFileModel.model_validate(
                yaml.safe_load(plan_path.read_text(encoding="utf-8")) or {}
            )
            plan_ids = {plan.id for plan in plans_file.plans}
            if plans_file.default not in plan_ids:
                errors.append(f"{plan_path}: default plan {plans_file.default} not found")
            if len(plan_ids) != len(plans_file.plans):
                errors.append(f"{plan_path}: duplicated plan id")
            plan_count = len(plans_file.plans)
            for plan in plans_file.plans:
                week_numbers = [week.week for week in plan.weeks]
                if week_numbers != list(range(1, len(plan.weeks) + 1)):
                    errors.append(f"{plan_path}: plan {plan.id} weeks must be sequential from 1")
                for week in plan.weeks:
                    if week.stage_id not in stage_ids:
                        errors.append(
                            f"{plan_path}: plan {plan.id} week {week.week} "
                            f"references unknown stage {week.stage_id}"
                        )
                    for uid in week.unit_ids:
                        if uid not in units:
                            errors.append(
                                f"{plan_path}: plan {plan.id} week {week.week} "
                                f"references unknown unit {uid}"
                            )
                    for rid in week.resource_ids:
                        if resource_ids and rid not in resource_ids:
                            errors.append(
                                f"{plan_path}: plan {plan.id} week {week.week} "
                                f"references unknown resource {rid}"
                            )
                    for lid in week.lesson_ids:
                        if lid not in lesson_ids:
                            errors.append(
                                f"{plan_path}: plan {plan.id} week {week.week} "
                                f"references unknown lesson {lid}"
                            )
        except (yaml.YAMLError, ValidationError) as exc:
            errors.append(f"{plan_path}: {exc}")

    framework_ids: set[str] = set()
    frameworks_path = CONTENT_DIR / "frameworks" / "registry.yaml"
    frameworks: list[FrameworkModel] = []
    if not frameworks_path.exists():
        errors.append(f"missing frameworks registry: {frameworks_path}")
    else:
        try:
            raw_frameworks = yaml.safe_load(frameworks_path.read_text(encoding="utf-8")) or {}
            for item in raw_frameworks.get("frameworks") or []:
                framework = FrameworkModel.model_validate(item)
                if framework.id in framework_ids:
                    errors.append(f"{frameworks_path}: duplicated framework id {framework.id}")
                framework_ids.add(framework.id)
                frameworks.append(framework)
        except (yaml.YAMLError, ValidationError) as exc:
            errors.append(f"{frameworks_path}: {exc}")

    space_ids: set[str] = set()
    space_orders: list[int] = []
    space_count = 0
    spaces_meta_path = CONTENT_DIR / "spaces" / "_meta.yaml"
    if not spaces_meta_path.exists():
        errors.append(f"missing spaces meta: {spaces_meta_path}")
    else:
        try:
            SpacesMetaModel.model_validate(
                yaml.safe_load(spaces_meta_path.read_text(encoding="utf-8")) or {}
            )
        except (yaml.YAMLError, ValidationError) as exc:
            errors.append(f"{spaces_meta_path}: {exc}")

    spaces_dir = CONTENT_DIR / "spaces"
    raw_spaces: list[tuple[Path, SpaceModel]] = []
    if spaces_dir.exists():
        for path in sorted(spaces_dir.glob("*/space.yaml")):
            try:
                space = SpaceModel.model_validate(
                    yaml.safe_load(path.read_text(encoding="utf-8")) or {}
                )
            except (yaml.YAMLError, ValidationError) as exc:
                errors.append(f"{path}: {exc}")
                continue
            space_count += 1
            raw_spaces.append((path, space))
            if space.id in space_ids:
                errors.append(f"{path}: duplicated space id {space.id}")
            space_ids.add(space.id)
            space_orders.append(space.order)
            if path.parent.name != space.id:
                errors.append(f"{path}: directory name must match space id {space.id}")
            if space.icon and space.icon not in ALLOWED_ICON_NAMES:
                errors.append(
                    f"{path}: space {space.id} uses unknown icon {space.icon!r}"
                )
            for fid in space.toolkit_refs:
                if framework_ids and fid not in framework_ids:
                    errors.append(f"{path}: space references unknown framework {fid}")
            if space.curriculum_source:
                if not (CONTENT_DIR / space.curriculum_source).exists():
                    errors.append(
                        f"{path}: curriculum_source not found: {space.curriculum_source}"
                    )

    if len(space_orders) != len(set(space_orders)):
        errors.append(f"{spaces_dir}: space order values must be unique")
    for path, space in raw_spaces:
        for other_id in [*space.prerequisites, *space.related_spaces]:
            if other_id not in space_ids:
                errors.append(f"{path}: space references unknown space {other_id}")
    for framework in frameworks:
        for sid in framework.used_by_spaces:
            if sid not in space_ids:
                errors.append(
                    f"{frameworks_path}: framework {framework.id} used_by unknown space {sid}"
                )
    expected_space_ids = {
        "starter",
        "llm-core",
        "agent-engineering",
        "knowledge-engineering",
        "data-engineering",
        "project-management",
        "architecture",
    }
    if space_ids and not expected_space_ids <= space_ids:
        missing = sorted(expected_space_ids - space_ids)
        errors.append(f"{spaces_dir}: missing expected spaces: {', '.join(missing)}")

    # Interview mode presets (007)
    interviews_path = CONTENT_DIR / "interviews.yaml"
    if not interviews_path.exists():
        errors.append(f"missing interview content: {interviews_path}")
    else:
        try:
            interview_file = InterviewsFileModel.model_validate(
                yaml.safe_load(interviews_path.read_text(encoding="utf-8")) or {}
            )
            mode_ids: set[str] = set()
            for mode in interview_file.modes:
                if mode.id in mode_ids:
                    errors.append(f"{interviews_path}: duplicated mode id {mode.id}")
                mode_ids.add(mode.id)
                if mode.icon and mode.icon not in ALLOWED_ICON_NAMES:
                    errors.append(
                        f"{interviews_path}: mode {mode.id} uses unknown icon {mode.icon!r}"
                    )
            required_modes = {"rapid", "oral", "project", "system", "full"}
            if not required_modes <= mode_ids:
                errors.append(
                    f"{interviews_path}: missing interview modes "
                    f"{sorted(required_modes - mode_ids)}"
                )
            preset_ids: set[str] = set()
            for kind, presets in interview_file.items.items():
                if kind not in {"project", "system"}:
                    errors.append(f"{interviews_path}: unknown preset kind {kind}")
                for preset in presets:
                    if preset.id in preset_ids:
                        errors.append(
                            f"{interviews_path}: duplicated preset id {preset.id}"
                        )
                    preset_ids.add(preset.id)
                    for uid in preset.linked_units:
                        if uid not in units:
                            errors.append(
                                f"{interviews_path}: preset {preset.id} "
                                f"references unknown unit {uid}"
                            )
            for kind in ("project", "system"):
                if len(interview_file.items.get(kind) or []) < 3:
                    errors.append(
                        f"{interviews_path}: preset kind {kind} needs at least 3 items"
                    )
        except (yaml.YAMLError, ValidationError) as exc:
            errors.append(f"{interviews_path}: {exc}")

    # Frontier Radar entries (008)
    frontier_entries_count = 0
    frontier_dir = CONTENT_DIR / "frontier"
    if frontier_dir.exists():
        entry_ids: set[str] = set()
        source_urls: set[str] = set()
        verified_entries = 0
        for path in sorted(frontier_dir.glob("*.yaml")):
            try:
                frontier_file = FrontierFileModel.model_validate(
                    yaml.safe_load(path.read_text(encoding="utf-8")) or {}
                )
            except (yaml.YAMLError, ValidationError) as exc:
                errors.append(f"{path}: {exc}")
                continue
            for entry in frontier_file.entries:
                frontier_entries_count += 1
                if entry.id in entry_ids:
                    errors.append(f"{path}: duplicated frontier id {entry.id}")
                entry_ids.add(entry.id)
                if entry.source_url in source_urls:
                    errors.append(
                        f"{path}: duplicated frontier source_url {entry.source_url}"
                    )
                source_urls.add(entry.source_url)
                for uid in entry.linked_units:
                    if uid not in units:
                        errors.append(
                            f"{path}: frontier {entry.id} references unknown unit {uid}"
                        )
                if entry.status == "verified":
                    verified_entries += 1
                    if not entry.verified_at:
                        errors.append(
                            f"{path}: verified frontier {entry.id} needs verified_at"
                        )
        if verified_entries and verified_entries < 20:
            errors.append(
                f"{frontier_dir}: need at least 20 verified frontier entries "
                f"(got {verified_entries})"
            )

    if errors:
        print(f"❌ content validation failed ({len(errors)} errors)")
        for err in errors:
            print(f"  - {err}")
        return 1

    print(
        "✅ content validation passed: "
        f"{len(units)} units, {len(seen_qids)} questions, "
        f"{stage_count} stages, {module_count} modules, "
        f"{len(resource_ids)} resources, {lesson_count} lessons, {plan_count} plans, "
        f"{space_count} spaces, {len(framework_ids)} frameworks, "
        f"{frontier_entries_count} frontier entries"
    )
    return 0


if __name__ == "__main__":
    sys.exit(validate())
