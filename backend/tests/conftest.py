import os
import tempfile
from pathlib import Path

_db_path = Path(tempfile.mkdtemp()) / "ewd-test.sqlite"
os.environ["DATABASE_URL"] = f"sqlite:///{_db_path}"
os.environ["SECRET_KEY"] = "test-secret"

from app.core.config import get_settings  # noqa: E402

get_settings.cache_clear()
