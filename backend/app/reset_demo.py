"""Wipe the database and load the demo semester again.

Run from the backend folder:  .venv/bin/python -m app.reset_demo
"""

from app.database.session import SessionLocal
from app.main import run_migrations, wait_for_db
from app.services.seed_service import reset_and_seed


def main() -> None:
    wait_for_db()
    run_migrations()
    db = SessionLocal()
    try:
        summary = reset_and_seed(db)
    finally:
        db.close()
    print(f"Loaded {summary['students']} students across {summary['weeks']} weeks.")


if __name__ == "__main__":
    main()
