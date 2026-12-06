"""Live online classes and who joined them.

Revision ID: 005_online_classes
Revises: 004_note_files
Create Date: 2026-12-03
"""

from alembic import op

from app.database.base import Base
from app import models  # noqa: F401

revision = "005_online_classes"
down_revision = "004_note_files"
branch_labels = None
depends_on = None

TABLES = ["online_classes", "online_class_joins"]


def upgrade() -> None:
    Base.metadata.create_all(bind=op.get_bind(), tables=[Base.metadata.tables[name] for name in TABLES])


def downgrade() -> None:
    Base.metadata.drop_all(bind=op.get_bind(), tables=[Base.metadata.tables[name] for name in reversed(TABLES)])
