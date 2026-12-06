"""Optional PDF attachment on a teacher note.

Revision ID: 004_note_files
Revises: 003_notes
Create Date: 2026-12-03

The PDF itself is stored on disk. These columns only remember the original
name, the random file name, and the size.
"""

import sqlalchemy as sa
from alembic import op

revision = "004_note_files"
down_revision = "003_notes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("notes")}
    if "file_name" not in columns:
        op.add_column("notes", sa.Column("file_name", sa.String(length=180), nullable=True))
    if "stored_name" not in columns:
        op.add_column("notes", sa.Column("stored_name", sa.String(length=64), nullable=True))
    if "file_size" not in columns:
        op.add_column("notes", sa.Column("file_size", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("notes", "file_size")
    op.drop_column("notes", "stored_name")
    op.drop_column("notes", "file_name")
