"""Create the early-warning tables.

Revision ID: 001_initial
Revises:
Create Date: 2026-12-03
"""

from alembic import op

from app.database.base import Base
from app import models  # noqa: F401

revision = "001_initial"
down_revision = None
branch_labels = None
depends_on = None


TABLES = [
    "users",
    "classes",
    "academic_terms",
    "students",
    "weekly_attendance",
    "assignments",
    "assignment_submissions",
    "test_scores",
    "weekly_risk_scores",
    "risk_factors",
    "interventions",
    "intervention_followups",
    "notifications",
    "audit_logs",
    "app_settings",
]


def upgrade() -> None:
    bind = op.get_bind()
    Base.metadata.create_all(bind=bind, tables=[Base.metadata.tables[name] for name in TABLES])


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind, tables=[Base.metadata.tables[name] for name in TABLES])
