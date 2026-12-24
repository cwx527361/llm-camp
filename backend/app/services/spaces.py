"""Learning-space registry: spaces, lanes, frameworks and progress aggregation."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml
from sqlalchemy.orm import Session

from app.services.curriculum import build_curriculum


class SpaceNotFoundError(LookupError):
    pass


def _read_yaml(path: Path) -> dict[str, Any]:
    if not path.exists():
        raise ValueError(f"missing content file: {path}")
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"content file must be a YAML mapping: {path}")
    return data


def _load_meta(content_dir: Path) -> dict[str, Any]:
    return _read_yaml(content_dir / "spaces" / "_meta.yaml")


def _load_frameworks(content_dir: Path) -> list[dict[str, Any]]:
    data = _read_yaml(content_dir / "frameworks" / "registry.yaml")
    return [item for item in data.get("frameworks") or [] if isinstance(item, dict)]


def _load_spaces(content_dir: Path) -> list[dict[str, Any]]:
    spaces_dir = content_dir / "spaces"
    spaces: list[dict[str, Any]] = []
    if not spaces_dir.exists():
        return spaces
    for path in sorted(spaces_dir.glob("*/space.yaml")):
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
        if not isinstance(data, dict) or not data.get("id"):
            raise ValueError(f"invalid space file: {path}")
        spaces.append(data)
    spaces.sort(key=lambda item: (int(item.get("order", 99)), str(item.get("id"))))
    return spaces


def _space_progress(db: Session, content_dir: Path, space: dict[str, Any]) -> dict[str, Any]:
    if not space.get("curriculum_source"):
        return {
            "curriculum_available": False,
            "items": 0,
            "completed_items": 0,
            "percent": 0,
            "units": 0,
            "completed_units": 0,
            "lessons": 0,
            "completed_lessons": 0,
        }
    curriculum = build_curriculum(db, content_dir)
    totals = curriculum["totals"]
    percent = (
        round(totals["completed_items"] / totals["items"] * 100) if totals["items"] else 0
    )
    return {
        "curriculum_available": True,
        "items": totals["items"],
        "completed_items": totals["completed_items"],
        "percent": percent,
        "units": totals["units"],
        "completed_units": totals["completed_units"],
        "lessons": totals["lessons"],
        "completed_lessons": totals["completed_lessons"],
    }


def _resolve_frameworks(
    space: dict[str, Any], frameworks_by_id: dict[str, dict[str, Any]]
) -> list[dict[str, Any]]:
    resolved: list[dict[str, Any]] = []
    for fid in space.get("toolkit_refs") or []:
        framework = frameworks_by_id.get(str(fid))
        if framework is not None:
            resolved.append(framework)
    return resolved


def _brief(space: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": space["id"],
        "name": space.get("name", space["id"]),
        "icon": space.get("icon", ""),
        "kind": space.get("kind", "domain"),
        "status": space.get("status", "planned"),
        "order": space.get("order", 99),
        "tagline": space.get("tagline", ""),
    }


def _with_resolved_links(space: dict[str, Any], by_id: dict[str, dict[str, Any]]) -> dict[str, Any]:
    result = dict(space)
    result["prerequisites_info"] = [
        _brief(by_id[pid]) for pid in space.get("prerequisites") or [] if pid in by_id
    ]
    result["related_info"] = [
        _brief(by_id[rid]) for rid in space.get("related_spaces") or [] if rid in by_id
    ]
    return result


def list_spaces(db: Session, content_dir: Path) -> dict[str, Any]:
    meta = _load_meta(content_dir)
    spaces = _load_spaces(content_dir)
    frameworks = _load_frameworks(content_dir)
    frameworks_by_id = {str(item["id"]): item for item in frameworks}
    by_id = {str(space["id"]): space for space in spaces}

    items: list[dict[str, Any]] = []
    for space in spaces:
        item = _with_resolved_links(space, by_id)
        item["frameworks"] = _resolve_frameworks(space, frameworks_by_id)
        item["framework_count"] = len(item["frameworks"])
        item["progress"] = _space_progress(db, content_dir, space)
        item["lane_summaries"] = {
            lane: (item.get("lanes") or {}).get(lane, {}).get("summary", "")
            for lane in ("theory", "lab", "engineering")
        }
        items.append(item)

    return {
        "version": 1,
        "updated_at": meta.get("updated_at", ""),
        "total": len(items),
        "items": items,
        "lanes": meta.get("lanes") or {},
        "framework_lane": meta.get("framework_lane") or {},
        "mastery_levels": meta.get("mastery_levels") or [],
        "newbie_mode": meta.get("newbie_mode") or [],
        "frameworks_total": len(frameworks),
    }


def get_space(db: Session, content_dir: Path, space_id: str) -> dict[str, Any]:
    meta = _load_meta(content_dir)
    spaces = _load_spaces(content_dir)
    frameworks = _load_frameworks(content_dir)
    frameworks_by_id = {str(item["id"]): item for item in frameworks}
    by_id = {str(space["id"]): space for space in spaces}
    space = by_id.get(space_id)
    if space is None:
        raise SpaceNotFoundError(f"space not found: {space_id}")

    result = _with_resolved_links(space, by_id)
    result["frameworks"] = _resolve_frameworks(space, frameworks_by_id)
    result["progress"] = _space_progress(db, content_dir, space)
    curriculum_meta: dict[str, Any] | None = None
    if space.get("curriculum_source"):
        curriculum = build_curriculum(db, content_dir)
        curriculum_meta = {
            "title": curriculum["title"],
            "subtitle": curriculum["subtitle"],
            "estimated_weeks": curriculum["estimated_weeks"],
            "totals": curriculum["totals"],
            "stage_count": len(curriculum["stages"]),
        }
    result["curriculum_meta"] = curriculum_meta
    result["lanes_meta"] = meta.get("lanes") or {}
    result["framework_lane_meta"] = meta.get("framework_lane") or {}
    result["mastery_levels"] = meta.get("mastery_levels") or []
    result["newbie_mode"] = meta.get("newbie_mode") or []
    return result
