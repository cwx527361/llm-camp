"""frontier radar read/save progress

Revision ID: 0008_frontier
Revises: 0007_interviews
Create Date: 2026-12-24
"""

import sqlalchemy as sa

from alembic import op

revision = "0008_frontier"
down_revision = "0007_interviews"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "frontier_progress",
        sa.Column("entry_id", sa.String(length=64), primary_key=True),
        sa.Column("read", sa.Boolean(), nullable=False),
        sa.Column("saved", sa.Boolean(), nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("saved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("frontier_progress")
