"""What a student sees about themselves.

Only their own records. No risk score, band, or staff notes are returned here.
Goals use the same cutoffs as the score, phrased as targets rather than labels.
"""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import AttendanceMark, Intervention, Student
from app.services.academics import current_data_week, get_current_term, get_settings_dict, load_raw_weeks
from app.utils.constants import INTERVENTION_TYPE_LABELS


def _avg(values: list[float]) -> float | None:
    return round(sum(values) / len(values), 1) if values else None


def overview(db: Session, student: Student) -> dict:
    term = get_current_term(db)
    week = current_data_week(db, term)
    settings = get_settings_dict(db)
    raw = load_raw_weeks(db, student, term.id)
    window = int(settings["recent_window_weeks"])
    recent = [row for row in raw if row["week"] > week - window]

    attended, held = _lesson_totals(db, student)

    assigned = sum(row["assigned"] for row in raw)
    submitted = sum(row["submitted"] for row in raw)
    recent_assigned = sum(row["assigned"] for row in recent)
    recent_submitted = sum(row["submitted"] for row in recent)
    tests = [row["test_score"] for row in raw if row["test_score"] is not None]
    recent_attendance = _avg([row["attendance"] for row in recent])
    recent_tests = _avg([row["test_score"] for row in recent if row["test_score"] is not None])
    recent_missed = 0.0 if recent_assigned == 0 else (recent_assigned - recent_submitted) / recent_assigned * 100

    attendance_goal = max(band["min_inclusive"] for band in settings["attendance_bands"])
    missed_goal = min(band["max_inclusive"] for band in settings["missed_bands"])
    test_goal = max(band["min_inclusive"] for band in settings["test_bands"])

    goals = [
        {
            "key": "attendance",
            "label": "Attend lessons",
            "target": f"{attendance_goal:g}% or more",
            "value": f"{recent_attendance:g}%" if recent_attendance is not None else "—",
            "met": recent_attendance is not None and recent_attendance >= attendance_goal,
        },
        {
            "key": "assignments",
            "label": "Hand in assignments",
            "target": f"Miss no more than {missed_goal:g}%",
            "value": f"{recent_submitted} of {recent_assigned} submitted",
            "met": recent_missed <= missed_goal,
        },
        {
            "key": "tests",
            "label": "Weekly tests",
            "target": f"Average {test_goal:g} or more",
            "value": f"{recent_tests:g}" if recent_tests is not None else "—",
            "met": recent_tests is not None and recent_tests >= test_goal,
        },
    ]

    support = [
        {
            "id": item.id,
            "type": INTERVENTION_TYPE_LABELS.get(item.intervention_type, item.intervention_type),
            "date": item.intervention_date.isoformat(),
            "mentor": item.mentor_name,
            "follow_up_date": item.follow_up_date.isoformat() if item.follow_up_date else None,
            "status": item.status,
        }
        for item in db.query(Intervention).filter_by(student_id=student.id).order_by(Intervention.intervention_date.desc())
    ]

    return {
        "student": {
            "id": student.id,
            "full_name": student.full_name,
            "student_code": student.student_code,
            "email": student.email,
            "class_name": student.class_group.name,
            "department": student.class_group.department,
        },
        "term": {"name": term.name, "total_weeks": term.total_weeks, "current_week": week},
        "window_weeks": window,
        "totals": {
            "lessons_attended": attended,
            "lessons_held": held,
            "attendance_percent": round(attended / held * 100, 1) if held else None,
            "assignments_submitted": submitted,
            "assignments_assigned": assigned,
            "test_average": _avg(tests),
            "latest_test": tests[-1] if tests else None,
            "best_test": max(tests) if tests else None,
        },
        "goals": goals,
        "series": [
            {
                "week": row["week"],
                "attendance": row["attendance"],
                "assignments": 0 if row["assigned"] == 0 else round(row["submitted"] / row["assigned"] * 100, 1),
                "test_score": row["test_score"],
            }
            for row in raw
        ],
        "support": support,
    }


def _lesson_totals(db: Session, student: Student) -> tuple[int, int]:
    statuses = [status for (status,) in db.query(AttendanceMark.status).filter(AttendanceMark.student_id == student.id)]
    attended = sum(1 for status in statuses if status in ("present", "late"))
    return attended, len(statuses)
