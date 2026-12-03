from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, get_db
from app.models import SchoolClass, Student, User, WeeklyAttendance
from app.schemas.requests import StudentCreate, StudentUpdate, WeekInput
from app.services.academics import (
    build_profile,
    ensure_class_assignments,
    get_current_term,
    get_settings_dict,
    replace_student_risk,
    upsert_week,
)
from app.services.analytics import ensure_known_category, list_students
from app.services.audit import write_audit
from app.services.model_service import predict_student
from app.services.notifications import rebuild_notifications

router = APIRouter(prefix="/students", tags=["students"])


@router.get("")
def students(
    search: str | None = None,
    class_id: int | None = None,
    category: str | None = None,
    page: int = 1,
    page_size: int = 12,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    try:
        category = ensure_known_category(category)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    page_size = min(max(page_size, 1), 100)
    return list_students(db, search, class_id, category, max(page, 1), page_size)


@router.post("")
def create_student(
    payload: StudentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if payload.email and "@" not in payload.email:
        raise HTTPException(status_code=400, detail="Email must contain @, or be left blank.")
    if db.query(Student).filter(Student.student_code == payload.student_code.strip()).first():
        raise HTTPException(status_code=409, detail="That student ID already exists.")
    school_class = db.get(SchoolClass, payload.class_id)
    if school_class is None:
        raise HTTPException(status_code=404, detail="Class not found.")
    term = get_current_term(db)
    ensure_class_assignments(db, school_class.id, term)
    student = Student(
        student_code=payload.student_code.strip(),
        full_name=payload.full_name.strip(),
        email=payload.email.strip() if payload.email else None,
        class_id=school_class.id,
        enrollment_date=payload.enrollment_date,
        pattern=None,
    )
    db.add(student)
    db.flush()
    write_audit(db, user.id, "create_student", "student", str(student.id), f"Added {student.full_name}.")
    db.commit()
    db.refresh(student)
    return {"id": student.id, "student_code": student.student_code}


@router.get("/{student_id}")
def student_profile(
    student_id: int,
    week: int | None = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    student = (
        db.query(Student)
        .options(joinedload(Student.class_group))
        .filter(Student.id == student_id)
        .one_or_none()
    )
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found.")
    term = get_current_term(db)
    profile = build_profile(db, student, term, week)
    profile["model_estimate"] = predict_student(db, student)
    profile["window_weeks"] = get_settings_dict(db)["recent_window_weeks"]
    return profile


@router.put("/{student_id}")
def update_student(
    student_id: int,
    payload: StudentUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    student = db.get(Student, student_id)
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found.")
    if payload.email is not None and payload.email != "" and "@" not in payload.email:
        raise HTTPException(status_code=400, detail="Email must contain @, or be left blank.")
    if payload.class_id is not None and payload.class_id != student.class_id:
        has_weeks = db.query(WeeklyAttendance).filter_by(student_id=student.id).first()
        if has_weeks is not None:
            raise HTTPException(
                status_code=400,
                detail="This student already has weekly records, so the class cannot be changed.",
            )
        if db.get(SchoolClass, payload.class_id) is None:
            raise HTTPException(status_code=404, detail="Class not found.")
        student.class_id = payload.class_id
    if payload.full_name:
        student.full_name = payload.full_name.strip()
    if payload.email is not None:
        student.email = payload.email.strip() or None
    write_audit(db, user.id, "update_student", "student", str(student.id), f"Updated {student.full_name}.")
    db.commit()
    return {"ok": True}


@router.delete("/{student_id}")
def delete_student(
    student_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    student = db.get(Student, student_id)
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found.")
    name = student.full_name
    db.delete(student)
    write_audit(db, user.id, "delete_student", "student", str(student_id), f"Removed {name}.")
    db.commit()
    rebuild_notifications(db)
    db.commit()
    return {"ok": True}


@router.put("/{student_id}/weeks/{week}")
def save_week(
    student_id: int,
    week: int,
    payload: WeekInput,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if payload.week != week:
        raise HTTPException(status_code=400, detail="The week in the form does not match the address.")
    student = db.query(Student).options(joinedload(Student.class_group)).filter(Student.id == student_id).one_or_none()
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found.")
    term = get_current_term(db)
    try:
        upsert_week(
            db,
            student,
            term,
            week,
            payload.attendance_percent,
            payload.assignments_submitted,
            payload.test_score,
        )
        replace_student_risk(db, student, term, get_settings_dict(db))
        rebuild_notifications(db)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    write_audit(
        db,
        user.id,
        "update_week",
        "student",
        str(student.id),
        f"Updated week {week} for {student.full_name}. Risk scores were recalculated.",
    )
    db.commit()
    return build_profile(db, student, term, week)
