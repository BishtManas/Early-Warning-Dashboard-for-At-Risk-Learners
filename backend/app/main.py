"""FastAPI entry point.

The app creates tables on startup and, if the database is empty, loads the
synthetic semester so a fresh install is ready to open.
"""

import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.routes import auth, catalog, dashboard, data, interventions, notifications, reports, risk, students
from app.database.base import Base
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


@asynccontextmanager
async def lifespan(_: FastAPI):
    wait_for_db()
    Base.metadata.create_all(bind=engine)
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

app.include_router(auth.router, prefix="/api")
app.include_router(catalog.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(students.router, prefix="/api")
app.include_router(risk.router, prefix="/api")
app.include_router(interventions.router, prefix="/api")
app.include_router(notifications.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(data.router, prefix="/api")


@app.get("/")
def root():
    return {"message": "Early-Warning Dashboard API", "docs": "/docs"}
