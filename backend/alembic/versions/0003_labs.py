"""labs and experiments run history

Revision ID: 0003_labs
Revises: 0002_content
Create Date: 2026-12-22
"""

import sqlalchemy as sa

from alembic import op

revision = "0003_labs"
down_revision = "0002_content"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "lab_runs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("lab_id", sa.String(length=64), nullable=False),
        sa.Column("kind", sa.String(length=16), nullable=False),
        sa.Column("passed", sa.Boolean(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("duration_ms", sa.Integer(), nullable=False),
        sa.Column("code_md5", sa.String(length=32), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_lab_runs_lab_id", "lab_runs", ["lab_id"])

    op.create_table(
        "experiment_runs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("exp_id", sa.String(length=64), nullable=False),
        sa.Column("exit_code", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("duration_ms", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_experiment_runs_exp_id", "experiment_runs", ["exp_id"])


def downgrade() -> None:
    op.drop_index("ix_experiment_runs_exp_id", table_name="experiment_runs")
    op.drop_table("experiment_runs")
    op.drop_index("ix_lab_runs_lab_id", table_name="lab_runs")
    op.drop_table("lab_runs")
