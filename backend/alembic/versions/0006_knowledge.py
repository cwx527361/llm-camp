"""personal knowledge vault notes and wiki-link index

Revision ID: 0006_knowledge
Revises: 0005_lessons
Create Date: 2026-12-24
"""

import sqlalchemy as sa

from alembic import op

revision = "0006_knowledge"
down_revision = "0005_lessons"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "knowledge_notes",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("title", sa.String(length=240), nullable=False),
        sa.Column("content_md", sa.Text(), nullable=False),
        sa.Column("tags", sa.JSON(), nullable=False),
        sa.Column("source_refs", sa.JSON(), nullable=False),
        sa.Column("content_hash", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "knowledge_links",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "from_note_id",
            sa.String(length=64),
            sa.ForeignKey("knowledge_notes.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("to_note_id", sa.String(length=64), nullable=True),
        sa.Column("raw_title", sa.String(length=240), nullable=False),
    )
    op.create_index("ix_knowledge_links_from_note_id", "knowledge_links", ["from_note_id"])
    op.create_index("ix_knowledge_links_to_note_id", "knowledge_links", ["to_note_id"])


def downgrade() -> None:
    op.drop_index("ix_knowledge_links_to_note_id", table_name="knowledge_links")
    op.drop_index("ix_knowledge_links_from_note_id", table_name="knowledge_links")
    op.drop_table("knowledge_links")
    op.drop_table("knowledge_notes")
