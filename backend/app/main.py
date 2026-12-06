"""FastAPI entry point.

The app applies database migrations on startup and, if the database is empty,
loads the synthetic semester so a fresh install is ready to open.

Every staff router is guarded by `require_staff`, so a student account can
never reach risk scores, even by calling the API directly.
"""

import logging
import time
from contextlib import asynccontextmanager
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.deps import require_staff
from app.api.routes import (
    attendance,
    auth,
    catalog,
    chat,
    dashboard,
    data,
    interventions,
    me,
    notes,
    notifications,
    online_classes,
    reports,
    risk,
    students,
)
from app.core.config import get_settings
from app.database.session import SessionLocal, engine
from app.models import User
from app.services.seed_service import seed_database

logger = logging.getLogger("ewd")


def wait_for_db() -> None:
    last_error: Exception | None = None
    for _ in range(30):
        try:
            with engine.connect() as connection:
                connection.execute(text("SELECT 1"))
            return
        except Exception as exc:  # database may still be starting
            last_error = exc
            time.sleep(1)
    raise RuntimeError(f"Could not connect to the database: {last_error}")


def run_migrations() -> None:
    config = Config()
    config.set_main_option("script_location", str(Path(__file__).resolve().parents[1] / "migrations"))
    config.set_main_option("sqlalchemy.url", get_settings().database_url.replace("%", "%%"))
    command.upgrade(config, "head")


@asynccontextmanager
async def lifespan(_: FastAPI):
    wait_for_db()
    run_migrations()
    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            logger.warning("Empty database detected. Generating the demo cohort.")
            seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Early-Warning Dashboard API",
    description="Staff-only API for screening academic risk, explaining the score, and tracking support.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

staff_only = [Depends(require_staff)]

app.include_router(auth.router, prefix="/api")
app.include_router(me.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(notes.router, prefix="/api")
app.include_router(online_classes.router, prefix="/api")
for router in (
    catalog.router,
    dashboard.router,
    students.router,
    risk.router,
    interventions.router,
    notifications.router,
    reports.router,
    data.router,
    attendance.router,
):
    app.include_router(router, prefix="/api", dependencies=staff_only)


@app.get("/")
def root():
    return {"message": "Early-Warning Dashboard API", "docs": "/docs"}
