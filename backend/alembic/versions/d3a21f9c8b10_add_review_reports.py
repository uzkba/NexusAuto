"""add review reports moderation queue

Revision ID: d3a21f9c8b10
Revises: 9c4e7f2a1b3d
Create Date: 2026-12-05 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d3a21f9c8b10"
down_revision: Union[str, Sequence[str], None] = "9c4e7f2a1b3d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "review_reports",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("review_id", sa.Integer(), sa.ForeignKey("reviews.id", ondelete="CASCADE"), nullable=False),
        sa.Column("reporter_id", sa.Uuid(), sa.ForeignKey("students.user_id", ondelete="CASCADE"), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("review_id", "reporter_id", name="uq_review_reports_review_reporter"),
    )
    op.create_index("ix_review_reports_review_id", "review_reports", ["review_id"])


def downgrade() -> None:
    op.drop_index("ix_review_reports_review_id", table_name="review_reports")
    op.drop_table("review_reports")
