"""Teacher notes shared with students.

Revision ID: 003_notes
Revises: 002_register_and_chat
Create Date: 2026-12-03
"""

from alembic import op

from app.database.base import Base
from app import models  # noqa: F401

revision = "003_notes"
down_revision = "002_register_and_chat"
branch_labels = None
depends_on = None

TABLES = ["notes", "note_reads"]


def upgrade() -> None:
    Base.metadata.create_all(bind=op.get_bind(), tables=[Base.metadata.tables[name] for name in TABLES])


def downgrade() -> None:
    Base.metadata.drop_all(bind=op.get_bind(), tables=[Base.metadata.tables[name] for name in reversed(TABLES)])
