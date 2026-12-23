"""Curriculum map, resource library and week plan loading (spec 002 / 003 / 010)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.serializers import unit_summary
from app.db.models import Unit, UnitProgress


def _read_yaml(path: Path) -> dict[str, Any]:
    if not path.exists():
        raise ValueError(f"missing content file: {path}")
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"content file must be a YAML mapping: {path}")
    return data


def _project_unit(
    unit: Unit,
    progress: UnitProgress | None,
    done_ids: set[str],
) -> dict[str, Any]:
    if progress is not None and progress.status == "done":
        state = "done"
    elif all(pre in done_ids for pre in (unit.prerequisites or [])):
        state = "available"
    else:
        state = "locked"
    item = unit_summary(unit, progress)
    item["state"] = state
    return item


def _progress(units: list[dict[str, Any]]) -> dict[str, Any]:
    total = len(units)
    completed = sum(1 for unit in units if unit.get("state") == "done")
    if total == 0:
        state = "not_started"
    elif completed == total:
        state = "done"
    elif completed > 0:
        state = "in_progress"
    else:
        state = "not_started"
    return {
        "total_units": total,
        "completed_units": completed,
        "percent": round(completed / total * 100) if total else 0,
        "state": state,
    }


def build_curriculum(db: Session, content_dir: Path) -> dict[str, Any]:
    curriculum = _read_yaml(content_dir / "curriculum.yaml")
    resources_file = _read_yaml(content_dir / "resources.yaml")
    plans_file = _read_yaml(content_dir / "plan.yaml")

    resources: list[dict[str, Any]] = list(resources_file.get("resources") or [])
    resource_by_id = {str(item["id"]): dict(item) for item in resources}

    units = list(
        db.scalars(
            select(Unit).order_by(Unit.track, Unit.stage, Unit.order, Unit.id)
        ).all()
    )
    unit_by_id = {unit.id: unit for unit in units}
    progress_rows = db.scalars(select(UnitProgress)).all()
    progress_map = {row.unit_id: row for row in progress_rows}
    done_ids = {row.unit_id for row in progress_rows if row.status == "done"}

    resource_stage_refs: dict[str, list[dict[str, str]]] = {}
    resource_module_refs: dict[str, list[dict[str, str]]] = {}
    stages_out: list[dict[str, Any]] = []
    total_modules = 0

    for raw_stage in sorted(curriculum.get("stages") or [], key=lambda item: item["order"]):
        stage = dict(raw_stage)
        stage_units: list[dict[str, Any]] = []
        modules_out: list[dict[str, Any]] = []
        for raw_module in stage.get("modules") or []:
            module = dict(raw_module)
            total_modules += 1
            module_units = [
                _project_unit(unit_by_id[uid], progress_map.get(uid), done_ids)
                for uid in module.get("unit_ids") or []
                if uid in unit_by_id
            ]
            module_resources = [
                resource_by_id[rid]
                for rid in module.get("resource_ids") or []
                if rid in resource_by_id
            ]
            module["units"] = module_units
            module["resources"] = module_resources
            module["progress"] = _progress(module_units)
            module["learning_mode"] = "deep-unit" if module_units else "resource-practice"
            stage_units.extend(module_units)
            for rid in module.get("resource_ids") or []:
                if rid not in resource_by_id:
                    continue
                refs = resource_stage_refs.setdefault(rid, [])
                if not any(ref["id"] == stage["id"] for ref in refs):
                    refs.append({"id": stage["id"], "title": stage["short_title"]})
                resource_module_refs.setdefault(rid, []).append(
                    {"id": module["id"], "title": module["title"]}
                )
            modules_out.append(module)

        stage["modules"] = modules_out
        stage["progress"] = _progress(stage_units)
        stages_out.append(stage)

    resources_out: list[dict[str, Any]] = []
    for resource in resources:
        rid = str(resource["id"])
        enriched = dict(resource)
        enriched["stages"] = resource_stage_refs.get(rid, [])
        enriched["modules"] = resource_module_refs.get(rid, [])
        resources_out.append(enriched)

    stage_by_id = {stage["id"]: stage for stage in stages_out}
    plans_out: list[dict[str, Any]] = []
    for raw_plan in plans_file.get("plans") or []:
        plan = {
            "id": raw_plan["id"],
            "title": raw_plan["title"],
            "description": raw_plan.get("description", ""),
            "weeks": [],
        }
        for raw_week in raw_plan.get("weeks") or []:
            week = dict(raw_week)
            stage_ref = stage_by_id.get(str(week.get("stage_id")))
            week["stage"] = (
                {
                    "id": stage_ref["id"],
                    "title": stage_ref["title"],
                    "short_title": stage_ref["short_title"],
                    "icon": stage_ref.get("icon", ""),
                    "order": stage_ref["order"],
                }
                if stage_ref
                else None
            )
            week["units"] = [
                _project_unit(unit_by_id[uid], progress_map.get(uid), done_ids)
                for uid in week.get("unit_ids") or []
                if uid in unit_by_id
            ]
            week["resources"] = [
                resource_by_id[rid]
                for rid in week.get("resource_ids") or []
                if rid in resource_by_id
            ]
            plan["weeks"].append(week)
        plans_out.append(plan)

    return {
        "version": curriculum.get("version", 1),
        "updated_at": str(curriculum.get("updated_at", "")),
        "title": curriculum.get("title", "学习路线"),
        "subtitle": curriculum.get("subtitle", ""),
        "estimated_weeks": curriculum.get("estimated_weeks", 10),
        "how_to_use": curriculum.get("how_to_use") or [],
        "stages": stages_out,
        "resources": resources_out,
        "plans": plans_out,
        "default_plan": plans_file.get("default") or (plans_out[0]["id"] if plans_out else None),
        "totals": {
            "units": len(units),
            "completed_units": len(done_ids),
            "stages": len(stages_out),
            "modules": total_modules,
            "resources": len(resources_out),
        },
    }
