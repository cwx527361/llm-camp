"""frontier keyword subscriptions and fetched items

Revision ID: 0009_frontier_search
Revises: 0008_frontier
Create Date: 2026-12-24
"""

import sqlalchemy as sa

from alembic import op

revision = "0009_frontier_search"
down_revision = "0008_frontier"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "frontier_subscriptions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("keyword", sa.String(length=120), nullable=False),
        sa.Column("sources", sa.JSON(), nullable=False),
        sa.Column("interval_minutes", sa.Integer(), nullable=False),
        sa.Column("max_results", sa.Integer(), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False),
        sa.Column("last_run_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_status", sa.String(length=16), nullable=True),
        sa.Column("last_error", sa.Text(), nullable=True),
        sa.Column("last_fetched_count", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "frontier_fetched_items",
        sa.Column("id", sa.String(length=96), primary_key=True),
        sa.Column(
            "subscription_id",
            sa.String(length=36),
            sa.ForeignKey("frontier_subscriptions.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("keyword", sa.String(length=120), nullable=False),
        sa.Column("source", sa.String(length=24), nullable=False),
        sa.Column("external_id", sa.String(length=160), nullable=False),
        sa.Column("title", sa.String(length=400), nullable=False),
        sa.Column("url", sa.String(length=600), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("authors", sa.JSON(), nullable=False),
        sa.Column("published_date", sa.String(length=20), nullable=False),
        sa.Column("category", sa.String(length=24), nullable=False),
        sa.Column("source_type", sa.String(length=24), nullable=False),
        sa.Column("tags", sa.JSON(), nullable=False),
        sa.Column("raw", sa.JSON(), nullable=False),
        sa.Column("fetched_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("source", "external_id", name="uq_frontier_external_item"),
    )
    op.create_index(
        "ix_frontier_fetched_items_subscription_id",
        "frontier_fetched_items",
        ["subscription_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_frontier_fetched_items_subscription_id",
        table_name="frontier_fetched_items",
    )
    op.drop_table("frontier_fetched_items")
    op.drop_table("frontier_subscriptions")
