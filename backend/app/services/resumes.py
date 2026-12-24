"""Resume upload parsing and persistence (PDF / DOCX / TXT / Markdown)."""

from __future__ import annotations

import base64
import binascii
import hashlib
import io
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.serializers import iso
from app.db.models import ResumeProfile, utcnow

MAX_RESUME_BYTES = 8 * 1024 * 1024
MAX_RESUME_CHARS = 60_000


class ResumeError(ValueError):
    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


def _extract_pdf(data: bytes) -> str:
    try:
        from pypdf import PdfReader
    except ImportError as exc:  # pragma: no cover - dependency missing
        raise ResumeError("PDF 解析组件未安装", 500) from exc
    try:
        reader = PdfReader(io.BytesIO(data))
        pages = [page.extract_text() or "" for page in reader.pages]
    except Exception as exc:
        raise ResumeError(f"PDF 解析失败：{exc}", 422) from exc
    text = "\n".join(pages).strip()
    if not text:
        raise ResumeError(
            "PDF 未提取到可读文本，可能是扫描版/图片简历；"
            "请复制文字粘贴，或上传 DOCX/TXT/Markdown。",
            422,
        )
    return text


def _extract_docx(data: bytes) -> str:
    try:
        from docx import Document
    except ImportError as exc:  # pragma: no cover - dependency missing
        raise ResumeError("DOCX 解析组件未安装", 500) from exc
    try:
        document = Document(io.BytesIO(data))
    except Exception as exc:
        raise ResumeError(f"DOCX 解析失败：{exc}", 422) from exc
    lines = [paragraph.text.strip() for paragraph in document.paragraphs if paragraph.text.strip()]
    for table in document.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                lines.append(" | ".join(cells))
    text = "\n".join(lines).strip()
    if not text:
        raise ResumeError("DOCX 未提取到文本内容", 422)
    return text


def extract_resume_text(filename: str, data: bytes) -> tuple[str, str, str]:
    """Return (title, text, content_type)."""
    safe_name = Path(filename or "resume").name.strip() or "resume"
    suffix = Path(safe_name).suffix.lower()
    if suffix in {".txt", ".md", ".markdown"}:
        text = data.decode("utf-8-sig", errors="replace")
        content_type = "text/markdown" if suffix in {".md", ".markdown"} else "text/plain"
    elif suffix == ".pdf":
        text = _extract_pdf(data)
        content_type = "application/pdf"
    elif suffix == ".docx":
        text = _extract_docx(data)
        content_type = (
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
    elif suffix == ".doc":
        raise ResumeError("暂不支持旧版 .doc，请另存为 .docx 或 PDF 后上传。", 422)
    else:
        raise ResumeError("仅支持 PDF / DOCX / TXT / Markdown 简历文件。", 422)
    text = text.strip()
    if len(text) < 20:
        raise ResumeError("简历文本过短，请确认文件内容可读（至少 20 个字符）。", 422)
    if len(text) > MAX_RESUME_CHARS:
        text = text[:MAX_RESUME_CHARS]
    title = Path(safe_name).stem[:120] or "我的简历"
    return title, text, content_type


def create_resume_from_bytes(
    db: Session, filename: str, data: bytes
) -> ResumeProfile:
    if not data:
        raise ResumeError("文件为空", 422)
    if len(data) > MAX_RESUME_BYTES:
        raise ResumeError("文件过大（最大 8 MB）", 413)
    title, text, content_type = extract_resume_text(filename, data)
    return _save_resume(db, title, filename, content_type, text, len(data))


def create_resume_from_upload(
    db: Session, filename: str, content_base64: str
) -> ResumeProfile:
    try:
        padded = content_base64 + "=" * (-len(content_base64) % 4)
        data = base64.b64decode(padded, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ResumeError("简历文件编码无效（需要 base64）", 422) from exc
    return create_resume_from_bytes(db, filename, data)


def create_resume_from_text(
    db: Session, text: str, title: str = "粘贴的简历"
) -> ResumeProfile:
    cleaned = text.strip()
    if len(cleaned) < 20:
        raise ResumeError("简历文本至少需要 20 个字符", 422)
    if len(cleaned) > MAX_RESUME_CHARS:
        cleaned = cleaned[:MAX_RESUME_CHARS]
    safe_title = (title or "粘贴的简历").strip()[:120] or "粘贴的简历"
    return _save_resume(db, safe_title, "", "text/plain", cleaned, len(cleaned.encode("utf-8")))


def _save_resume(
    db: Session, title: str, filename: str, content_type: str, text: str, size_bytes: int
) -> ResumeProfile:
    now = utcnow()
    resume = ResumeProfile(
        id=str(uuid.uuid4()),
        filename=filename[:240],
        content_type=content_type,
        title=title[:200],
        text_md=text,
        text_hash=hashlib.sha256(text.encode("utf-8")).hexdigest(),
        size_bytes=size_bytes,
        created_at=now,
        updated_at=now,
    )
    db.add(resume)
    db.commit()
    db.refresh(resume)
    return resume


def resume_summary(resume: ResumeProfile) -> dict[str, Any]:
    return {
        "id": resume.id,
        "title": resume.title,
        "filename": resume.filename,
        "content_type": resume.content_type,
        "size_bytes": resume.size_bytes,
        "text_chars": len(resume.text_md or ""),
        "excerpt": " ".join((resume.text_md or "").split())[:180],
        "has_diagnosis": resume.diagnosis_json is not None,
        "diagnosed_at": iso(resume.diagnosed_at),
        "created_at": iso(resume.created_at),
        "updated_at": iso(resume.updated_at),
    }


def resume_detail(resume: ResumeProfile) -> dict[str, Any]:
    data = resume_summary(resume)
    data.update(
        {
            "text_md": resume.text_md,
            "text_hash": resume.text_hash,
            "diagnosis": resume.diagnosis_json,
        }
    )
    return data


def list_resumes(db: Session) -> dict[str, Any]:
    rows = list(
        db.scalars(select(ResumeProfile).order_by(ResumeProfile.updated_at.desc())).all()
    )
    return {"items": [resume_summary(row) for row in rows], "total": len(rows)}


def get_resume_model(db: Session, resume_id: str) -> ResumeProfile:
    resume = db.get(ResumeProfile, resume_id)
    if resume is None:
        raise ResumeError(f"简历不存在：{resume_id}", 404)
    return resume


def delete_resume(db: Session, resume_id: str) -> None:
    resume = get_resume_model(db, resume_id)
    db.delete(resume)
    db.commit()


def set_diagnosis(
    db: Session, resume: ResumeProfile, diagnosis: dict[str, Any]
) -> ResumeProfile:
    now = utcnow()
    resume.diagnosis_json = diagnosis
    resume.diagnosed_at = now
    resume.updated_at = now
    db.add(resume)
    db.commit()
    db.refresh(resume)
    return resume


def diagnosis_response(
    resume: ResumeProfile, model: str, diagnosed_at: datetime | None
) -> dict[str, Any]:
    return {
        "resume_id": resume.id,
        "title": resume.title,
        "diagnosis": resume.diagnosis_json,
        "model": model,
        "diagnosed_at": iso(diagnosed_at),
    }
