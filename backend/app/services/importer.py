"""CSV import with row-level validation.

Valid rows are saved. Invalid rows are reported and skipped. A student ID that
already exists is reused only when the name matches.
"""

from __future__ import annotations

import io
from datetime import datetime

import pandas as pd
from sqlalchemy.orm import Session

from app.models import Assignment, SchoolClass, Student
from app.services.academics import ensure_class_assignments, get_current_term, upsert_week

REQUIRED = [
    "student_code",
    "full_name",
    "class_code",
    "week",
    "attendance_percent",
    "assignments_assigned",
    "assignments_submitted",
    "test_score",
]


def import_csv(db: Session, content: bytes) -> dict:
    if not content or not content.strip():
        raise ValueError("The file is empty.")
    try:
        frame = pd.read_csv(io.BytesIO(content))
    except Exception as exc:
        raise ValueError("Could not read this file as a CSV.") from exc
    frame.columns = [str(column).strip().lower() for column in frame.columns]
    missing = [column for column in REQUIRED if column not in frame.columns]
    if missing:
        raise ValueError("Missing columns: " + ", ".join(missing) + ".")
    if frame.empty:
        raise ValueError("The file has a header but no student rows.")

    term = get_current_term(db)
    classes = {row.code: row for row in db.query(SchoolClass).all()}
    errors: list[dict] = []
    notices: list[str] = []
    seen_weeks: set[tuple[str, int]] = set()
    names_in_file: dict[str, str] = {}
    valid_rows: list[dict] = []

    for index, record in frame.iterrows():
        row_number = int(index) + 2
        try:
            parsed = _parse_row(record, term.total_weeks)
        except ValueError as exc:
            errors.append({"row": row_number, "message": str(exc)})
            continue
        code = parsed["student_code"]
        if code in names_in_file and names_in_file[code] != parsed["full_name"]:
            errors.append({"row": row_number, "message": f"{code} is given two different names in this file."})
            continue
        names_in_file[code] = parsed["full_name"]
        key = (code, parsed["week"])
        if key in seen_weeks:
            errors.append({"row": row_number, "message": f"Duplicate week {parsed['week']} for {code} in this file."})
            continue
        seen_weeks.add(key)
        school_class = classes.get(parsed["class_code"])
        if school_class is None:
            errors.append(
                {
                    "row": row_number,
                    "message": f"Unknown class code {parsed['class_code']}. Use one of: {', '.join(sorted(classes))}.",
                }
            )
            continue
        assigned = (
            db.query(Assignment)
            .filter_by(class_id=school_class.id, term_id=term.id, week_number=parsed["week"])
            .count()
        )
        if assigned == 0:
            ensure_class_assignments(db, school_class.id, term)
            assigned = (
                db.query(Assignment)
                .filter_by(class_id=school_class.id, term_id=term.id, week_number=parsed["week"])
                .count()
            )
        if parsed["assignments_assigned"] != assigned:
            errors.append(
                {
                    "row": row_number,
                    "message": (
                        f"Week {parsed['week']} in {school_class.code} has {assigned} assignments, "
                        f"but the file says {parsed['assignments_assigned']}."
                    ),
                }
            )
            continue
        if parsed["assignments_submitted"] > assigned:
            errors.append({"row": row_number, "message": "Submitted assignments cannot exceed assigned assignments."})
            continue
        existing = db.query(Student).filter_by(student_code=code).one_or_none()
        if existing is not None and existing.full_name.strip().lower() != parsed["full_name"].lower():
            errors.append(
                {
                    "row": row_number,
                    "message": f"{code} already belongs to {existing.full_name}.",
                }
            )
            continue
        parsed["class_id"] = school_class.id
        parsed["existing"] = existing
        parsed["row_number"] = row_number
        valid_rows.append(parsed)

    created_students = 0
    updated_weeks = 0
    students_touched: set[int] = set()
    for parsed in valid_rows:
        student = parsed["existing"]
        if student is None:
            student = db.query(Student).filter_by(student_code=parsed["student_code"]).one_or_none()
        if student is None:
            student = Student(
                student_code=parsed["student_code"],
                full_name=parsed["full_name"],
                email=parsed["email"],
                class_id=parsed["class_id"],
                enrollment_date=parsed["enrollment_date"],
                pattern=None,
            )
            db.add(student)
            db.flush()
            created_students += 1
            notices.append(f"Created {student.student_code} · {student.full_name}.")
        elif student.email != parsed["email"] and parsed["email"]:
            student.email = parsed["email"]
        upsert_week(
            db,
            student,
            term,
            parsed["week"],
            parsed["attendance_percent"],
            parsed["assignments_submitted"],
            parsed["test_score"],
        )
        updated_weeks += 1
        students_touched.add(student.id)

    return {
        "imported_rows": len(valid_rows),
        "created_students": created_students,
        "updated_weeks": updated_weeks,
        "student_ids": list(students_touched),
        "errors": errors,
        "notices": notices,
    }


def _parse_row(record: pd.Series, total_weeks: int) -> dict:
    code = _text(record.get("student_code"))
    name = _text(record.get("full_name"))
    class_code = _text(record.get("class_code"))
    if not code or not name or not class_code:
        raise ValueError("Student ID, name, and class code are required.")
    week = _int(record.get("week"), "Week")
    if week < 1 or week > total_weeks:
        raise ValueError(f"Week must be between 1 and {total_weeks}.")
    attendance = _float(record.get("attendance_percent"), "Attendance")
    if attendance < 0 or attendance > 100:
        raise ValueError("Attendance must be between 0 and 100.")
    test_score = _float(record.get("test_score"), "Test score")
    if test_score < 0 or test_score > 100:
        raise ValueError("Test score must be between 0 and 100.")
    assigned = _int(record.get("assignments_assigned"), "Assignments assigned")
    submitted = _int(record.get("assignments_submitted"), "Assignments submitted")
    if assigned < 0 or submitted < 0:
        raise ValueError("Assignment counts cannot be negative.")
    if submitted > assigned:
        raise ValueError("Submitted assignments cannot exceed assigned assignments.")
    email = _text(record.get("email")) if "email" in record else ""
    if email and "@" not in email:
        raise ValueError("Email must contain @, or be left blank.")
    enrollment = record.get("enrollment_date") if "enrollment_date" in record else None
    if enrollment is None or (isinstance(enrollment, float) and pd.isna(enrollment)) or str(enrollment).strip() == "":
        enrollment_date = datetime(2026, 8, 3).date()
    else:
        parsed = pd.to_datetime(enrollment, errors="coerce")
        if pd.isna(parsed):
            raise ValueError("Enrollment date must look like YYYY-MM-DD.")
        enrollment_date = parsed.date()
    return {
        "student_code": code,
        "full_name": name,
        "email": email or None,
        "class_code": class_code,
        "week": week,
        "attendance_percent": attendance,
        "assignments_assigned": assigned,
        "assignments_submitted": submitted,
        "test_score": test_score,
        "enrollment_date": enrollment_date,
    }


def _text(value) -> str:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return ""
    return str(value).strip()


def _float(value, label: str) -> float:
    if value is None or (isinstance(value, float) and pd.isna(value)) or str(value).strip() == "":
        raise ValueError(f"{label} is missing.")
    try:
        return float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{label} must be a number.") from exc


def _int(value, label: str) -> int:
    number = _float(value, label)
    if abs(number - round(number)) > 1e-6:
        raise ValueError(f"{label} must be a whole number.")
    return int(round(number))
