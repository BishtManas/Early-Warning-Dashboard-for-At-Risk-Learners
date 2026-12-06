"""Lesson register for teachers and the read-only view for students."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import AttendanceMark, AttendanceSession, SchoolClass, Student, User, WeeklyAttendance
from app.services.academics import (
    ensure_class_sessions,
    get_current_term,
    get_settings_dict,
    recalc_weekly_attendance,
    replace_student_risk,
)
from app.services.audit import write_audit
from app.services.notifications import rebuild_notifications

STATUSES = ("present", "late", "absent")
DAY_NAMES = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")


def _session_dict(session: AttendanceSession, marked: int | None = None, present: int | None = None) -> dict:
    return {
        "id": session.id,
        "week": session.week_number,
        "number": session.session_number,
        "date": session.session_date.isoformat(),
        "day": DAY_NAMES[session.session_date.weekday()],
        "period": session.period,
        "marked": marked,
        "present": present,
    }


def register_payload(db: Session, class_id: int, week: int, session_number: int) -> dict:
    term = get_current_term(db)
    school_class = db.get(SchoolClass, class_id)
    if school_class is None:
        raise LookupError("Class not found.")
    if week < 1 or week > term.total_weeks:
        raise ValueError(f"Week must be between 1 and {term.total_weeks}.")
    ensure_class_sessions(db, class_id, term)
    db.commit()
    sessions = (
        db.query(AttendanceSession)
        .filter_by(class_id=class_id, term_id=term.id, week_number=week)
        .order_by(AttendanceSession.session_number)
        .all()
    )
    current = next((item for item in sessions if item.session_number == session_number), None)
    if current is None:
        raise ValueError("That lesson does not exist for this week.")

    students = db.query(Student).filter_by(class_id=class_id).order_by(Student.full_name).all()
    marks = db.query(AttendanceMark).filter(AttendanceMark.session_id.in_([item.id for item in sessions])).all()
    by_session: dict[int, list[AttendanceMark]] = {}
    for mark in marks:
        by_session.setdefault(mark.session_id, []).append(mark)
    current_marks = {mark.student_id: mark.status for mark in by_session.get(current.id, [])}
    weekly = {
        row.student_id: row
        for row in db.query(WeeklyAttendance).filter(
            WeeklyAttendance.term_id == term.id,
            WeeklyAttendance.week_number == week,
            WeeklyAttendance.student_id.in_([student.id for student in students]),
        )
    }

    session_rows = []
    for item in sessions:
        items = by_session.get(item.id, [])
        session_rows.append(
            _session_dict(item, len(items), sum(1 for mark in items if mark.status in ("present", "late")))
        )

    return {
        "class": {"id": school_class.id, "code": school_class.code, "name": school_class.name},
        "week": week,
        "total_weeks": term.total_weeks,
        "session": _session_dict(current),
        "sessions": session_rows,
        "students": [
            {
                "id": student.id,
                "student_code": student.student_code,
                "full_name": student.full_name,
                "status": current_marks.get(student.id),
                "week_attendance": weekly[student.id].attendance_percent if student.id in weekly else None,
            }
            for student in students
        ],
    }


def save_register(db: Session, user: User, class_id: int, week: int, session_number: int, marks: list[dict]) -> dict:
    term = get_current_term(db)
    ensure_class_sessions(db, class_id, term)
    session = (
        db.query(AttendanceSession)
        .filter_by(class_id=class_id, term_id=term.id, week_number=week, session_number=session_number)
        .one_or_none()
    )
    if session is None:
        raise ValueError("That lesson does not exist for this week.")
    if not marks:
        raise ValueError("Mark at least one student.")
    students = {student.id: student for student in db.query(Student).filter_by(class_id=class_id)}
    existing = {mark.student_id: mark for mark in db.query(AttendanceMark).filter_by(session_id=session.id)}
    changed = 0
    for item in marks:
        student_id = int(item["student_id"])
        status = str(item["status"])
        if status not in STATUSES:
            raise ValueError("Status must be present, late, or absent.")
        if student_id not in students:
            raise ValueError("Every student must belong to this class.")
        mark = existing.get(student_id)
        if mark is None:
            db.add(AttendanceMark(session_id=session.id, student_id=student_id, status=status, marked_by=user.id))
            changed += 1
        elif mark.status != status:
            mark.status = status
            mark.marked_by = user.id
            changed += 1
    db.flush()

    settings = get_settings_dict(db)
    for student_id in {int(item["student_id"]) for item in marks}:
        student = students[student_id]
        recalc_weekly_attendance(db, student, term, week)
        replace_student_risk(db, student, term, settings)
    rebuild_notifications(db)
    write_audit(
        db,
        user.id,
        "mark_attendance",
        "attendance_session",
        str(session.id),
        f"Marked {len(marks)} students for {session.session_date.isoformat()} period {session.period}. {changed} marks changed.",
    )
    db.commit()
    noun = "mark" if changed == 1 else "marks"
    return {
        "saved": len(marks),
        "changed": changed,
        "message": f"Register saved. {changed} {noun} changed and risk scores were recalculated.",
    }


def student_week_view(db: Session, student: Student, week: int) -> dict:
    term = get_current_term(db)
    ensure_class_sessions(db, student.class_id, term)
    db.commit()
    week = max(1, min(term.total_weeks, week))
    sessions = (
        db.query(AttendanceSession)
        .filter_by(class_id=student.class_id, term_id=term.id, week_number=week)
        .order_by(AttendanceSession.session_number)
        .all()
    )
    marks = {
        mark.session_id: mark.status
        for mark in db.query(AttendanceMark).filter(
            AttendanceMark.student_id == student.id,
            AttendanceMark.session_id.in_([item.id for item in sessions]),
        )
    }
    weeks = (
        db.query(WeeklyAttendance)
        .filter_by(student_id=student.id, term_id=term.id)
        .order_by(WeeklyAttendance.week_number)
        .all()
    )
    return {
        "week": week,
        "total_weeks": term.total_weeks,
        "sessions": [{**_session_dict(item), "status": marks.get(item.id)} for item in sessions],
        "weeks": [
            {
                "week": row.week_number,
                "attended": row.classes_attended,
                "held": row.classes_held,
                "percent": row.attendance_percent,
            }
            for row in weeks
        ],
    }
