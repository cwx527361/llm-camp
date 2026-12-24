"""AI interviewer: resumes, generated plans and interview runs

Revision ID: 0010_ai_interview
Revises: 0009_frontier_search
Create Date: 2026-12-24
"""

import sqlalchemy as sa

from alembic import op

revision = "0010_ai_interview"
down_revision = "0009_frontier_search"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "resumes",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("filename", sa.String(length=240), nullable=False),
        sa.Column("content_type", sa.String(length=120), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("text_md", sa.Text(), nullable=False),
        sa.Column("text_hash", sa.String(length=64), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("diagnosis_json", sa.JSON(), nullable=True),
        sa.Column("diagnosed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "ai_interview_plans",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "resume_id",
            sa.String(length=36),
            sa.ForeignKey("resumes.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("company", sa.String(length=160), nullable=False),
        sa.Column("role", sa.String(length=160), nullable=False),
        sa.Column("jd_text", sa.Text(), nullable=False),
        sa.Column("questions_json", sa.JSON(), nullable=False),
        sa.Column("match_analysis_json", sa.JSON(), nullable=False),
        sa.Column("search_results_json", sa.JSON(), nullable=False),
        sa.Column("model", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_ai_interview_plans_resume_id", "ai_interview_plans", ["resume_id"])
    op.create_table(
        "ai_interview_runs",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "plan_id",
            sa.String(length=36),
            sa.ForeignKey("ai_interview_plans.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "resume_id",
            sa.String(length=36),
            sa.ForeignKey("resumes.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("company", sa.String(length=160), nullable=False),
        sa.Column("role", sa.String(length=160), nullable=False),
        sa.Column("jd_text", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("questions_json", sa.JSON(), nullable=False),
        sa.Column("pending_question_json", sa.JSON(), nullable=True),
        sa.Column("turns_json", sa.JSON(), nullable=False),
        sa.Column("last_evaluation_json", sa.JSON(), nullable=True),
        sa.Column("total_score", sa.Float(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_ai_interview_runs_plan_id", "ai_interview_runs", ["plan_id"])


def downgrade() -> None:
    op.drop_index("ix_ai_interview_runs_plan_id", table_name="ai_interview_runs")
    op.drop_table("ai_interview_runs")
    op.drop_index("ix_ai_interview_plans_resume_id", table_name="ai_interview_plans")
    op.drop_table("ai_interview_plans")
    op.drop_table("resumes")
