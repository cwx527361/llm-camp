"""ai tutor, drafts, rag chunks and today's study tasks

Revision ID: 0004_tutor
Revises: 0003_labs
Create Date: 2026-12-22
"""

import sqlalchemy as sa

from alembic import op

revision = "0004_tutor"
down_revision = "0003_labs"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "tutor_sessions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("mode", sa.String(length=24), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("unit_id", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "tutor_messages",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "session_id",
            sa.String(length=36),
            sa.ForeignKey("tutor_sessions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("role", sa.String(length=16), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("citations_json", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_tutor_messages_session_id", "tutor_messages", ["session_id"])

    op.create_table(
        "ai_drafts",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("kind", sa.String(length=24), nullable=False),
        sa.Column("unit_id", sa.String(length=64), nullable=True),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("question_id", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "rag_chunks",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("source_type", sa.String(length=24), nullable=False),
        sa.Column("source_id", sa.String(length=64), nullable=False),
        sa.Column("unit_id", sa.String(length=64), nullable=True),
        sa.Column("title", sa.String(length=240), nullable=False),
        sa.Column("url", sa.String(length=300), nullable=False),
        sa.Column("anchor", sa.String(length=120), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("search_text", sa.Text(), nullable=False),
        sa.Column("content_hash", sa.String(length=64), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_rag_chunks_unit_id", "rag_chunks", ["unit_id"])
    op.execute(
        "CREATE VIRTUAL TABLE rag_chunks_fts USING fts5("
        "chunk_id UNINDEXED, search_text, tokenize='unicode61')"
    )

    op.create_table(
        "study_tasks",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("date", sa.String(length=10), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("minutes", sa.Integer(), nullable=False),
        sa.Column("done", sa.Boolean(), nullable=False),
        sa.Column("source", sa.String(length=24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_study_tasks_date", "study_tasks", ["date"])


def downgrade() -> None:
    op.drop_index("ix_study_tasks_date", table_name="study_tasks")
    op.drop_table("study_tasks")
    op.execute("DROP TABLE IF EXISTS rag_chunks_fts")
    op.drop_index("ix_rag_chunks_unit_id", table_name="rag_chunks")
    op.drop_table("rag_chunks")
    op.drop_table("ai_drafts")
    op.drop_index("ix_tutor_messages_session_id", table_name="tutor_messages")
    op.drop_table("tutor_messages")
    op.drop_table("tutor_sessions")
