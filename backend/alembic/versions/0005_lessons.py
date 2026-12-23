"""lesson reading progress for in-platform module lessons

Revision ID: 0005_lessons
Revises: 0004_tutor
Create Date: 2026-12-23
"""

import sqlalchemy as sa

from alembic import op

revision = "0005_lessons"
down_revision = "0004_tutor"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "lesson_progress",
        sa.Column("lesson_id", sa.String(length=64), primary_key=True),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("lesson_progress")
