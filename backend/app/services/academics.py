"""Load academic facts, rebuild risk rows, and compare interventions.

Route functions should stay thin. Anything that decides what a score means,
or how a week of attendance becomes a stored row, lives here.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta

from sqlalchemy.orm import Session, joinedload

from app.models import (
    AcademicTerm,
    AppSetting,
    Assignment,
    AssignmentSubmission,
    AttendanceMark,
    AttendanceSession,
    Intervention,
    InterventionFollowup,
    RiskFactor,
    SchoolClass,
    Student,
    TestScore,
    User,
    WeeklyAttendance,
    WeeklyRiskScore,
)
from app.services.risk_engine import (
    DISCLAIMER,
    DEFAULT_SETTINGS,
    MAX_FACTOR_POINTS,
    compute_timeline,
    early_warning_text,
    validate_settings,
)
from app.utils.constants import ASSIGNMENT_TITLES, CLASSES_HELD_PER_WEEK, TEST_NAME

CAVEAT = (
    "These are changes observed after the intervention. "
    "They do not prove that the intervention caused the change."
)
FACTOR_LABELS = {
    "attendance": "Attendance",
    "assignment": "Assignments missed",
    "test": "Recent test average",
}


def get_current_term(db: Session) -> AcademicTerm:
    term = db.query(AcademicTerm).filter(AcademicTerm.is_current.is_(True)).one_or_none()
    if term is None:
        term = db.query(AcademicTerm).order_by(AcademicTerm.id.desc()).first()
    if term is None:
        raise ValueError("No academic term has been set up yet.")
    return term


def get_settings_dict(db: Session) -> dict:
    row = db.query(AppSetting).filter(AppSetting.key == "risk").one_or_none()
    if row is None:
        return dict(DEFAULT_SETTINGS)
    return validate_settings(row.value)


def save_settings_dict(db: Session, payload: dict) -> dict:
    cleaned = validate_settings(payload)
    row = db.query(AppSetting).filter(AppSetting.key == "risk").one_or_none()
    if row is None:
        db.add(AppSetting(key="risk", value=cleaned))
    else:
        row.value = cleaned
    db.flush()
    return cleaned


def week_start_for(term: AcademicTerm, week: int) -> date:
    return term.start_date + timedelta(days=(week - 1) * 7)


def week_number_for(term: AcademicTerm, day: date) -> int:
    if day <= term.start_date:
        return 1
    week = (day - term.start_date).days // 7 + 1
    return max(1, min(term.total_weeks, week))


def current_data_week(db: Session, term: AcademicTerm) -> int:
    from sqlalchemy import func

    value = (
        db.query(func.max(WeeklyRiskScore.week_number))
        .filter(WeeklyRiskScore.term_id == term.id)
        .scalar()
    )
    return int(value or 1)


def load_raw_weeks(db: Session, student: Student, term_id: int) -> list[dict]:
    db.flush()
    attendance = {
        row.week_number: row
        for row in db.query(WeeklyAttendance).filter_by(student_id=student.id, term_id=term_id)
    }
    tests = {
        row.week_number: row
        for row in db.query(TestScore).filter_by(student_id=student.id, term_id=term_id)
    }
    assignments = (
        db.query(Assignment)
        .filter_by(class_id=student.class_id, term_id=term_id)
        .order_by(Assignment.week_number, Assignment.id)
        .all()
    )
    by_week: dict[int, list[Assignment]] = {}
    for assignment in assignments:
        by_week.setdefault(assignment.week_number, []).append(assignment)
    submission_map = {
        row.assignment_id: row
        for row in db.query(AssignmentSubmission).filter_by(student_id=student.id)
    }
    weeks = sorted(set(attendance) & set(tests))
    raw = []
    for week in weeks:
        tasks = by_week.get(week, [])
        submitted = sum(1 for task in tasks if (sub := submission_map.get(task.id)) and sub.submitted)
        raw.append(
            {
                "week": week,
                "attendance": attendance[week].attendance_percent,
                "assigned": len(tasks),
                "submitted": submitted,
                "test_score": tests[week].score,
            }
        )
    return raw


def _explanation_payload(row: dict) -> dict:
    return {
        "reasons": row["reasons"],
        "suggestions": row["suggestions"],
        "category_change": row["category_change"],
        "disclaimer": row["disclaimer"],
        "window_weeks": row["window_weeks"],
        "weekly_attendance": row["weekly_attendance"],
        "weekly_assignment_completion": row["weekly_assignment_completion"],
        "weekly_submitted": row["weekly_submitted"],
        "weekly_assigned": row["weekly_assigned"],
        "weekly_test_score": row["weekly_test_score"],
        "previous_category": row["previous_category"],
    }


def replace_student_risk(db: Session, student: Student, term: AcademicTerm, settings: dict) -> list[dict]:
    raw = load_raw_weeks(db, student, term.id)
    existing_ids = [
        row_id
        for (row_id,) in db.query(WeeklyRiskScore.id).filter_by(student_id=student.id, term_id=term.id)
    ]
    if existing_ids:
        db.query(RiskFactor).filter(RiskFactor.weekly_risk_score_id.in_(existing_ids)).delete(
            synchronize_session=False
        )
        db.query(WeeklyRiskScore).filter(WeeklyRiskScore.id.in_(existing_ids)).delete(synchronize_session=False)
        db.flush()
    if not raw:
        return []
    timeline = compute_timeline(raw, settings)
    for row in timeline:
        score = WeeklyRiskScore(
            student_id=student.id,
            term_id=term.id,
            week_number=row["week"],
            attendance_percent=row["attendance_percent"],
            missed_assignment_percent=row["missed_percent"],
            assignment_completion=row["assignment_completion"],
            test_average=row["test_average"],
            attendance_points=row["attendance_points"],
            assignment_points=row["assignment_points"],
            test_points=row["test_points"],
            total_score=row["score"],
            category=row["category"],
            trend=row["trend"],
            score_change=row["score_change"],
            explanation=_explanation_payload(row),
        )
        db.add(score)
        db.flush()
        for factor in row["factors"]:
            db.add(
                RiskFactor(
                    weekly_risk_score_id=score.id,
                    factor_type=factor["factor"],
                    points=factor["points"],
                    metric_value=factor["metric_value"],
                    explanation=factor["explanation"],
                )
            )
    db.flush()
    return timeline


def recompute_all(db: Session) -> int:
    term = get_current_term(db)
    settings = get_settings_dict(db)
    db.query(RiskFactor).delete(synchronize_session=False)
    db.query(WeeklyRiskScore).delete(synchronize_session=False)
    db.flush()
    count = 0
    for student in db.query(Student).all():
        timeline = replace_student_risk(db, student, term, settings)
        if timeline:
            count += 1
    return count


def score_to_dict(score: WeeklyRiskScore | None) -> dict:
    if score is None:
        return {
            "week": None,
            "score": None,
            "category": None,
            "trend": None,
            "score_change": None,
            "attendance_percent": None,
            "missed_percent": None,
            "assignment_completion": None,
            "test_average": None,
            "attendance_points": None,
            "assignment_points": None,
            "test_points": None,
            "factors": [],
            "reasons": [],
            "suggestions": [],
            "category_change": None,
            "disclaimer": DISCLAIMER,
            "window_weeks": None,
            "weekly_attendance": None,
            "weekly_assignment_completion": None,
            "weekly_test_score": None,
        }
    explanation = score.explanation or {}
    factors = [
        {
            "factor": factor.factor_type,
            "points": factor.points,
            "max_points": MAX_FACTOR_POINTS.get(factor.factor_type, 0),
            "metric_value": factor.metric_value,
            "metric_label": FACTOR_LABELS.get(factor.factor_type, factor.factor_type),
            "explanation": factor.explanation,
        }
        for factor in sorted(score.factors, key=lambda item: ("attendance", "assignment", "test").index(item.factor_type) if item.factor_type in FACTOR_LABELS else 9)
    ]
    return {
        "week": score.week_number,
        "score": score.total_score,
        "category": score.category,
        "trend": score.trend,
        "score_change": score.score_change,
        "attendance_percent": score.attendance_percent,
        "missed_percent": score.missed_assignment_percent,
        "assignment_completion": score.assignment_completion,
        "test_average": score.test_average,
        "attendance_points": score.attendance_points,
        "assignment_points": score.assignment_points,
        "test_points": score.test_points,
        "factors": factors,
        "reasons": explanation.get("reasons", []),
        "suggestions": explanation.get("suggestions", []),
        "category_change": explanation.get("category_change"),
        "disclaimer": explanation.get("disclaimer", DISCLAIMER),
        "window_weeks": explanation.get("window_weeks"),
        "weekly_attendance": explanation.get("weekly_attendance"),
        "weekly_assignment_completion": explanation.get("weekly_assignment_completion"),
        "weekly_submitted": explanation.get("weekly_submitted"),
        "weekly_assigned": explanation.get("weekly_assigned"),
        "weekly_test_score": explanation.get("weekly_test_score"),
        "previous_category": explanation.get("previous_category"),
    }


def student_brief(student: Student, class_group: SchoolClass, score: WeeklyRiskScore | None) -> dict:
    risk = score_to_dict(score)
    return {
        "id": student.id,
        "student_code": student.student_code,
        "full_name": student.full_name,
        "email": student.email,
        "class_id": class_group.id,
        "class_name": class_group.name,
        "class_code": class_group.code,
        "department": class_group.department,
        "enrollment_date": student.enrollment_date.isoformat(),
        "synthetic_pattern": student.pattern,
        **risk,
    }


def timeline_from_scores(scores: list[WeeklyRiskScore]) -> list[dict]:
    rows = []
    for score in sorted(scores, key=lambda item: item.week_number):
        payload = score_to_dict(score)
        rows.append(payload)
    return rows


def upsert_week(
    db: Session,
    student: Student,
    term: AcademicTerm,
    week: int,
    attendance_percent: float,
    assignments_submitted: int,
    test_score: float,
) -> None:
    if week < 1 or week > term.total_weeks:
        raise ValueError(f"Week must be between 1 and {term.total_weeks}.")
    if attendance_percent < 0 or attendance_percent > 100:
        raise ValueError("Attendance must be between 0 and 100.")
    if test_score < 0 or test_score > 100:
        raise ValueError("Test score must be between 0 and 100.")
    assignments = (
        db.query(Assignment)
        .filter_by(class_id=student.class_id, term_id=term.id, week_number=week)
        .order_by(Assignment.id)
        .all()
    )
    if not assignments:
        raise ValueError("This class has no assignments for that week yet.")
    if assignments_submitted < 0 or assignments_submitted > len(assignments):
        raise ValueError(
            f"Assignments submitted must be between 0 and {len(assignments)} for week {week}."
        )

    attended = int(round(attendance_percent / 100 * CLASSES_HELD_PER_WEEK))
    set_week_marks(db, student, term, week, attended)
    recalc_weekly_attendance(db, student, term, week)

    test = (
        db.query(TestScore)
        .filter_by(student_id=student.id, term_id=term.id, week_number=week, test_name=TEST_NAME)
        .one_or_none()
    )
    if test is None:
        db.add(
            TestScore(
                student_id=student.id,
                term_id=term.id,
                week_number=week,
                test_name=TEST_NAME,
                score=test_score,
                max_score=100,
            )
        )
    else:
        test.score = test_score

    due = week_start_for(term, week) + timedelta(days=6)
    for index, assignment in enumerate(assignments):
        submitted = index < assignments_submitted
        existing = (
            db.query(AssignmentSubmission)
            .filter_by(assignment_id=assignment.id, student_id=student.id)
            .one_or_none()
        )
        if existing is None:
            db.add(
                AssignmentSubmission(
                    assignment_id=assignment.id,
                    student_id=student.id,
                    submitted=submitted,
                    score=test_score if submitted else None,
                    submitted_at=datetime.combine(due, datetime.min.time()) if submitted else None,
                )
            )
        else:
            existing.submitted = submitted
            existing.score = test_score if submitted else None
            existing.submitted_at = datetime.combine(due, datetime.min.time()) if submitted else None
    db.flush()


def session_slot(term: AcademicTerm, week: int, number: int) -> tuple[date, int]:
    """Lessons run Monday to Friday, two periods a day."""
    day = week_start_for(term, week) + timedelta(days=(number - 1) // 2)
    period = (number - 1) % 2 + 1
    return day, period


def ensure_class_sessions(db: Session, class_id: int, term: AcademicTerm) -> None:
    existing = {
        (week, number)
        for week, number in db.query(AttendanceSession.week_number, AttendanceSession.session_number).filter_by(
            class_id=class_id, term_id=term.id
        )
    }
    if len(existing) >= term.total_weeks * CLASSES_HELD_PER_WEEK:
        return
    for week in range(1, term.total_weeks + 1):
        for number in range(1, CLASSES_HELD_PER_WEEK + 1):
            if (week, number) in existing:
                continue
            day, period = session_slot(term, week, number)
            db.add(
                AttendanceSession(
                    class_id=class_id,
                    term_id=term.id,
                    week_number=week,
                    session_number=number,
                    session_date=day,
                    period=period,
                )
            )
    db.flush()


def set_week_marks(
    db: Session,
    student: Student,
    term: AcademicTerm,
    week: int,
    attended: int,
    marked_by: int | None = None,
) -> None:
    """Rewrite a student's register for one week so it shows `attended` lessons."""
    ensure_class_sessions(db, student.class_id, term)
    sessions = (
        db.query(AttendanceSession)
        .filter_by(class_id=student.class_id, term_id=term.id, week_number=week)
        .order_by(AttendanceSession.session_number)
        .all()
    )
    marks = {
        mark.session_id: mark
        for mark in db.query(AttendanceMark).filter(
            AttendanceMark.student_id == student.id,
            AttendanceMark.session_id.in_([session.id for session in sessions]),
        )
    }
    for index, session in enumerate(sessions):
        status = "present" if index < attended else "absent"
        mark = marks.get(session.id)
        if mark is None:
            db.add(AttendanceMark(session_id=session.id, student_id=student.id, status=status, marked_by=marked_by))
        else:
            mark.status = status
            mark.marked_by = marked_by
    db.flush()


def recalc_weekly_attendance(db: Session, student: Student, term: AcademicTerm, week: int) -> float | None:
    """Weekly attendance is always derived from the register. Late counts as attended."""
    db.flush()
    rows = (
        db.query(AttendanceMark.status)
        .join(AttendanceSession, AttendanceSession.id == AttendanceMark.session_id)
        .filter(
            AttendanceMark.student_id == student.id,
            AttendanceSession.term_id == term.id,
            AttendanceSession.week_number == week,
        )
        .all()
    )
    held = len(rows)
    if held == 0:
        return None
    attended = sum(1 for (status,) in rows if status in ("present", "late"))
    percent = round(attended / held * 100, 1)
    weekly = (
        db.query(WeeklyAttendance)
        .filter_by(student_id=student.id, term_id=term.id, week_number=week)
        .one_or_none()
    )
    if weekly is None:
        db.add(
            WeeklyAttendance(
                student_id=student.id,
                term_id=term.id,
                week_number=week,
                attendance_percent=percent,
                classes_held=held,
                classes_attended=attended,
            )
        )
    else:
        weekly.attendance_percent = percent
        weekly.classes_held = held
        weekly.classes_attended = attended
    db.flush()
    return percent


def ensure_class_assignments(db: Session, class_id: int, term: AcademicTerm) -> None:
    existing = (
        db.query(Assignment.week_number)
        .filter_by(class_id=class_id, term_id=term.id)
        .distinct()
        .count()
    )
    if existing >= term.total_weeks:
        return
    for week in range(1, term.total_weeks + 1):
        for title in ASSIGNMENT_TITLES:
            found = (
                db.query(Assignment)
                .filter_by(class_id=class_id, term_id=term.id, week_number=week, title=title)
                .one_or_none()
            )
            if found is None:
                db.add(
                    Assignment(
                        class_id=class_id,
                        term_id=term.id,
                        title=title,
                        week_number=week,
                        due_date=week_start_for(term, week) + timedelta(days=6),
                        max_score=100,
                    )
                )
    db.flush()


def snapshot_for_date(db: Session, student_id: int, term: AcademicTerm, day: date) -> WeeklyRiskScore | None:
    week = week_number_for(term, day)
    score = (
        db.query(WeeklyRiskScore)
        .filter_by(student_id=student_id, term_id=term.id, week_number=week)
        .one_or_none()
    )
    if score is not None:
        return score
    return (
        db.query(WeeklyRiskScore)
        .filter(WeeklyRiskScore.student_id == student_id, WeeklyRiskScore.term_id == term.id, WeeklyRiskScore.week_number <= week)
        .order_by(WeeklyRiskScore.week_number.desc())
        .first()
    )


def apply_before_snapshot(db: Session, intervention: Intervention, term: AcademicTerm) -> None:
    score = snapshot_for_date(db, intervention.student_id, term, intervention.intervention_date)
    if score is None:
        intervention.before_week = None
        return
    intervention.before_week = score.week_number
    intervention.before_attendance = score.attendance_percent
    intervention.before_assignment_completion = score.assignment_completion
    intervention.before_test_average = score.test_average
    intervention.before_risk_score = score.total_score


def evaluate_intervention(db: Session, intervention: Intervention, term: AcademicTerm) -> dict:
    if intervention.before_week is None or intervention.before_risk_score is None:
        return {"evaluable": False, "message": "Not enough data to evaluate yet.", "caveat": CAVEAT}
    after = (
        db.query(WeeklyRiskScore)
        .filter(
            WeeklyRiskScore.student_id == intervention.student_id,
            WeeklyRiskScore.term_id == term.id,
            WeeklyRiskScore.week_number > intervention.before_week,
        )
        .order_by(WeeklyRiskScore.week_number.desc())
        .first()
    )
    if after is None:
        return {"evaluable": False, "message": "Not enough data to evaluate yet.", "caveat": CAVEAT}
    before = {
        "week": intervention.before_week,
        "attendance": intervention.before_attendance,
        "assignment_completion": intervention.before_assignment_completion,
        "test_average": intervention.before_test_average,
        "risk_score": intervention.before_risk_score,
    }
    after_payload = {
        "week": after.week_number,
        "attendance": after.attendance_percent,
        "assignment_completion": after.assignment_completion,
        "test_average": after.test_average,
        "risk_score": after.total_score,
    }
    deltas = {
        "attendance": round(after.attendance_percent - (intervention.before_attendance or 0), 1),
        "assignment_completion": round(
            after.assignment_completion - (intervention.before_assignment_completion or 0), 1
        ),
        "test_average": round(after.test_average - (intervention.before_test_average or 0), 1),
        "risk_score": int(after.total_score - (intervention.before_risk_score or 0)),
    }
    improved = sum(
        [
            deltas["attendance"] >= 5,
            deltas["assignment_completion"] >= 5,
            deltas["test_average"] >= 5,
        ]
    )
    if deltas["risk_score"] <= -10 and improved >= 1:
        message = "Observed improvement"
    elif deltas["risk_score"] >= 10:
        message = "Risk score increased after this date"
    else:
        message = "Little change observed"
    return {
        "evaluable": True,
        "message": message,
        "caveat": CAVEAT,
        "before": before,
        "after": after_payload,
        "deltas": deltas,
    }


def intervention_to_dict(db: Session, intervention: Intervention, term: AcademicTerm) -> dict:
    from app.utils.constants import INTERVENTION_TYPE_LABELS

    student = intervention.student
    evaluation = evaluate_intervention(db, intervention, term)
    return {
        "id": intervention.id,
        "student_id": student.id,
        "student_name": student.full_name,
        "student_code": student.student_code,
        "class_name": student.class_group.name,
        "intervention_type": intervention.intervention_type,
        "intervention_label": INTERVENTION_TYPE_LABELS.get(
            intervention.intervention_type, intervention.intervention_type
        ),
        "intervention_date": intervention.intervention_date.isoformat(),
        "description": intervention.description,
        "mentor_name": intervention.mentor_name,
        "expected_improvement": intervention.expected_improvement,
        "follow_up_date": intervention.follow_up_date.isoformat() if intervention.follow_up_date else None,
        "status": intervention.status,
        "created_at": intervention.created_at.isoformat() if intervention.created_at else None,
        "followups": [
            {
                "id": item.id,
                "followup_date": item.followup_date.isoformat(),
                "notes": item.notes,
                "outcome": item.outcome,
            }
            for item in intervention.followups
        ],
        "evaluation": evaluation,
    }


def build_profile(db: Session, student: Student, term: AcademicTerm, as_of: int | None) -> dict:
    scores = (
        db.query(WeeklyRiskScore)
        .options(joinedload(WeeklyRiskScore.factors))
        .filter_by(student_id=student.id, term_id=term.id)
        .all()
    )
    # joinedload with all() can duplicate; unique them
    unique_scores = {score.id: score for score in scores}
    ordered = sorted(unique_scores.values(), key=lambda item: item.week_number)
    focus_week = as_of or (ordered[-1].week_number if ordered else None)
    focus = next((score for score in ordered if score.week_number == focus_week), ordered[-1] if ordered else None)
    timeline = timeline_from_scores(ordered)
    series = []
    for score in ordered:
        explanation = score.explanation or {}
        series.append(
            {
                "week": score.week_number,
                "attendance": explanation.get("weekly_attendance", score.attendance_percent),
                "assignment_completion": explanation.get(
                    "weekly_assignment_completion", score.assignment_completion
                ),
                "test_score": explanation.get("weekly_test_score"),
                "risk_score": score.total_score,
                "category": score.category,
                "trend": score.trend,
                "window_attendance": score.attendance_percent,
                "window_assignment_completion": score.assignment_completion,
                "window_test_average": score.test_average,
            }
        )
    interventions = (
        db.query(Intervention)
        .options(joinedload(Intervention.followups), joinedload(Intervention.student).joinedload(Student.class_group))
        .filter(Intervention.student_id == student.id)
        .order_by(Intervention.intervention_date.desc())
        .all()
    )
    # unique because of joinedload
    seen = set()
    intervention_rows = []
    for item in interventions:
        if item.id in seen:
            continue
        seen.add(item.id)
        intervention_rows.append(intervention_to_dict(db, item, term))
    account = db.query(User.id).filter(User.student_id == student.id).scalar()
    return {
        "student": student_brief(student, student.class_group, focus),
        "account_user_id": account,
        "focus_week": focus_week,
        "total_weeks": term.total_weeks,
        "series": series,
        "narrative": early_warning_text(student.full_name, timeline, term.total_weeks),
        "interventions": intervention_rows,
        "history": [
            {
                "week": row["week"],
                "attendance": row["weekly_attendance"],
                "assignments_submitted": row.get("weekly_submitted"),
                "assignments_assigned": row.get("weekly_assigned"),
                "assignment_completion": row["weekly_assignment_completion"],
                "test_score": row["weekly_test_score"],
                "risk_score": row["score"],
                "category": row["category"],
                "trend": row["trend"],
                "score_change": row["score_change"],
                "category_change": row["category_change"],
            }
            for row in timeline
        ],
    }


def user_public(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "student_id": user.student_id,
    }


def term_public(term: AcademicTerm, week: int | None = None) -> dict:
    return {
        "id": term.id,
        "name": term.name,
        "start_date": term.start_date.isoformat(),
        "end_date": term.end_date.isoformat(),
        "total_weeks": term.total_weeks,
        "current_week": week,
        "is_current": term.is_current,
    }
