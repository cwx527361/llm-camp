from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.knowledge import (
    KnowledgeNotFoundError,
    KnowledgeValidationError,
    create_note,
    delete_note,
    get_note,
    list_notes,
    sync_vault,
    update_note,
)
from app.services.knowledge_graph import build_knowledge_graph, get_node_preview

router = APIRouter(tags=["knowledge"])


class NoteCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    content_md: str = ""
    tags: list[str] = Field(default_factory=list)
    source_refs: list[str] = Field(default_factory=list)


class NoteUpdate(BaseModel):
    title: str | None = None
    content_md: str | None = None
    tags: list[str] | None = None
    source_refs: list[str] | None = None


def _vault_dir(request: Request) -> Path:
    return request.app.state.settings.vault_dir


@router.get("/knowledge/notes")
def get_notes(
    q: str = Query(default=""),
    tag: str = Query(default=""),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return list_notes(db, query=q, tag=tag)


@router.post("/knowledge/notes", status_code=201)
def post_note(
    body: NoteCreate,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return create_note(db, _vault_dir(request), body.model_dump())
    except KnowledgeValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/knowledge/graph")
def get_knowledge_graph(request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    return build_knowledge_graph(db, request.app.state.settings.content_dir)


@router.get("/knowledge/preview")
def get_knowledge_preview(
    request: Request,
    node_id: str = Query(...),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return get_node_preview(db, request.app.state.settings.content_dir, node_id)
    except KnowledgeNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/knowledge/reindex")
def post_reindex(
    request: Request, db: Session = Depends(get_db)
) -> dict[str, int]:
    try:
        return sync_vault(db, _vault_dir(request))
    except KnowledgeValidationError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/knowledge/notes/{note_id}")
def get_note_detail(
    note_id: str, db: Session = Depends(get_db)
) -> dict[str, Any]:
    try:
        return get_note(db, note_id)
    except KnowledgeNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.put("/knowledge/notes/{note_id}")
def put_note(
    note_id: str,
    body: NoteUpdate,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return update_note(
            db,
            _vault_dir(request),
            note_id,
            body.model_dump(exclude_unset=True),
        )
    except KnowledgeNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except KnowledgeValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.delete("/knowledge/notes/{note_id}")
def remove_note(
    note_id: str,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        delete_note(db, _vault_dir(request), note_id)
    except KnowledgeNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"deleted": True, "id": note_id}
