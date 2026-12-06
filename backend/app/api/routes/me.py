"""Student self-service. Everything here is scoped to the signed-in student."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_db, require_student
from app.models import Student, User
from app.services.attendance import student_week_view
from app.services.academics import current_data_week, get_current_term
from app.services.student_portal import overview

router = APIRouter(prefix="/me", tags=["student portal"])


def _student(db: Session, user: User) -> Student:
    return db.get(Student, user.student_id)


@router.get("/overview")
def my_overview(db: Session = Depends(get_db), user: User = Depends(require_student)):
    return overview(db, _student(db, user))


@router.get("/attendance")
def my_attendance(week: int | None = None, db: Session = Depends(get_db), user: User = Depends(require_student)):
    student = _student(db, user)
    if week is None:
        week = current_data_week(db, get_current_term(db))
    return student_week_view(db, student, week)
