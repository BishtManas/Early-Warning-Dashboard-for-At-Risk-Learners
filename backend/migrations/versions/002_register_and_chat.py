"""Student accounts, lesson register, and messages.

Revision ID: 002_register_and_chat
Revises: 001_initial
Create Date: 2026-12-03

Revision 001 builds tables from the current models, so on a fresh database
`users.student_id` already exists. Each step checks before it changes anything.
"""

import sqlalchemy as sa
from alembic import op

from app.database.base import Base
from app import models  # noqa: F401

revision = "002_register_and_chat"
down_revision = "001_initial"
branch_labels = None
depends_on = None

NEW_TABLES = ["attendance_sessions", "attendance_marks", "messages"]


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = {column["name"] for column in inspector.get_columns("users")}
    if "student_id" not in columns:
        op.add_column("users", sa.Column("student_id", sa.Integer(), nullable=True))
        op.create_index("ix_users_student_id", "users", ["student_id"], unique=True)
        op.create_foreign_key(
            "fk_users_student_id", "users", "students", ["student_id"], ["id"], ondelete="CASCADE"
        )
    Base.metadata.create_all(bind=bind, tables=[Base.metadata.tables[name] for name in NEW_TABLES])


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind, tables=[Base.metadata.tables[name] for name in reversed(NEW_TABLES)])
    op.drop_constraint("fk_users_student_id", "users", type_="foreignkey")
    op.drop_index("ix_users_student_id", table_name="users")
    op.drop_column("users", "student_id")
