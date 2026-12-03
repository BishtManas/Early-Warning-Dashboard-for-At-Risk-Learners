"""Dashboard, ranking, and semester-replay queries."""

from __future__ import annotations

from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.models import SchoolClass, Student, TestScore, WeeklyAttendance, WeeklyRiskScore
from app.services.academics import (
    current_data_week,
    get_current_term,
    get_settings_dict,
    score_to_dict,
    student_brief,
    term_public,
    timeline_from_scores,
)
from app.services.risk_engine import category_for, early_warning_text
from app.utils.constants import MOVEMENT_PAIRS, SPOTLIGHT_NAME


def _unique_scores(scores: list[WeeklyRiskScore]) -> list[WeeklyRiskScore]:
    found: dict[int, WeeklyRiskScore] = {}
    for score in scores:
        found[score.id] = score
    return list(found.values())


def _scores_for_week(db: Session, term_id: int, week: int, class_id: int | None) -> list[WeeklyRiskScore]:
    query = (
        db.query(WeeklyRiskScore)
        .join(Student, Student.id == WeeklyRiskScore.student_id)
        .options(joinedload(WeeklyRiskScore.factors), joinedload(WeeklyRiskScore.student).joinedload(Student.class_group))
        .filter(WeeklyRiskScore.term_id == term_id, WeeklyRiskScore.week_number == week)
    )
    if class_id:
        query = query.filter(Student.class_id == class_id)
    return _unique_scores(query.all())


def _category_floor(settings: dict, label: str) -> int:
    bands = settings["category_bands"]
    if label == "low":
        return 0
    if label == "medium":
        return int(bands[0]["max_inclusive"]) + 1
    return int(bands[1]["max_inclusive"]) + 1


def dashboard_summary(db: Session, class_id: int | None) -> dict:
    term = get_current_term(db)
    settings = get_settings_dict(db)
    week = current_data_week(db, term)
    previous_week = week - 1 if week > 1 else None
    current = _scores_for_week(db, term.id, week, class_id)
    previous = _scores_for_week(db, term.id, previous_week, class_id) if previous_week else []
    prev_counts = _count_categories(previous)
    curr_counts = _count_categories(current)
    total = len(current)
    improving = sum(1 for score in current if score.trend == "improving")
    prev_improving = sum(1 for score in previous if score.trend == "improving")

    from app.models import Intervention

    intervention_query = db.query(Intervention).join(Student).filter(Intervention.status.in_(["planned", "in_progress"]))
    if class_id:
        intervention_query = intervention_query.filter(Student.class_id == class_id)
    active_interventions = intervention_query.count()

    def delta_text(delta: int, noun: str) -> str:
        if previous_week is None:
            return "No earlier week to compare"
        if delta == 0:
            return "No change vs last week"
        sign = "+" if delta > 0 else ""
        return f"{sign}{delta} {noun} vs last week"

    high_delta = curr_counts["high"] - prev_counts["high"]
    medium_delta = curr_counts["medium"] - prev_counts["medium"]
    low_delta = curr_counts["low"] - prev_counts["low"]
    improving_delta = improving - prev_improving

    kpis = [
        {
            "key": "total",
            "label": "Total students",
            "value": total,
            "hint": "With a score for this week",
            "delta": 0 if previous_week else None,
            "delta_text": "Same cohort as last week" if previous_week else "First recorded week",
            "tone": "neutral",
        },
        {
            "key": "high",
            "label": "High risk",
            "value": curr_counts["high"],
            "hint": f"Score {_category_floor(settings, 'high')} or above",
            "delta": high_delta if previous_week else None,
            "delta_text": delta_text(high_delta, "students"),
            "tone": "bad" if high_delta > 0 else "good" if high_delta < 0 else "neutral",
        },
        {
            "key": "medium",
            "label": "Medium risk",
            "value": curr_counts["medium"],
            "hint": f"Score {_category_floor(settings, 'medium')} to {int(settings['category_bands'][1]['max_inclusive'])}",
            "delta": medium_delta if previous_week else None,
            "delta_text": delta_text(medium_delta, "students"),
            "tone": "bad" if medium_delta > 0 else "good" if medium_delta < 0 else "neutral",
        },
        {
            "key": "low",
            "label": "Low risk",
            "value": curr_counts["low"],
            "hint": f"Score 0 to {int(settings['category_bands'][0]['max_inclusive'])}",
            "delta": low_delta if previous_week else None,
            "delta_text": delta_text(low_delta, "students"),
            "tone": "good" if low_delta > 0 else "bad" if low_delta < 0 else "neutral",
        },
        {
            "key": "improving",
            "label": "Improving",
            "value": improving,
            "hint": f"Score fell by at least {settings['trend_threshold']:g} points",
            "delta": improving_delta if previous_week else None,
            "delta_text": delta_text(improving_delta, "students"),
            "tone": "good" if improving_delta > 0 else "bad" if improving_delta < 0 else "neutral",
        },
        {
            "key": "interventions",
            "label": "Active interventions",
            "value": active_interventions,
            "hint": "Planned or in progress",
            "delta": None,
            "delta_text": "Open support actions",
            "tone": "neutral",
        },
    ]
    distribution = []
    for label in ("low", "medium", "high"):
        count = curr_counts[label]
        distribution.append(
            {
                "category": label,
                "count": count,
                "percent": round(count / total * 100, 1) if total else 0,
            }
        )
    return {
        "term": term_public(term, week),
        "week": week,
        "kpis": kpis,
        "distribution": distribution,
        "disclaimer": current[0].explanation.get("disclaimer") if current else "",
    }


def _count_categories(scores: list[WeeklyRiskScore]) -> dict[str, int]:
    counts = {"low": 0, "medium": 0, "high": 0}
    for score in scores:
        if score.category in counts:
            counts[score.category] += 1
    return counts


def dashboard_trends(db: Session, class_id: int | None) -> dict:
    term = get_current_term(db)
    week = current_data_week(db, term)
    attendance_query = (
        db.query(WeeklyAttendance.week_number, func.avg(WeeklyAttendance.attendance_percent))
        .join(Student, Student.id == WeeklyAttendance.student_id)
        .filter(WeeklyAttendance.term_id == term.id)
    )
    test_query = (
        db.query(TestScore.week_number, func.avg(TestScore.score))
        .join(Student, Student.id == TestScore.student_id)
        .filter(TestScore.term_id == term.id)
    )
    if class_id:
        attendance_query = attendance_query.filter(Student.class_id == class_id)
        test_query = test_query.filter(Student.class_id == class_id)
    attendance = [
        {"week": int(week_number), "average_attendance": round(float(average), 1)}
        for week_number, average in attendance_query.group_by(WeeklyAttendance.week_number).order_by(WeeklyAttendance.week_number)
    ]
    performance = [
        {"week": int(week_number), "average_score": round(float(average), 1)}
        for week_number, average in test_query.group_by(TestScore.week_number).order_by(TestScore.week_number)
    ]
    movement = risk_movement(db, class_id, week)
    return {
        "week": week,
        "attendance_trend": attendance,
        "performance_trend": performance,
        "risk_movement": movement["pairs"],
        "movement_summary": movement["summary"],
    }


def risk_movement(db: Session, class_id: int | None, week: int | None = None) -> dict:
    term = get_current_term(db)
    week = week or current_data_week(db, term)
    current = {score.student_id: score for score in _scores_for_week(db, term.id, week, class_id)}
    previous = {score.student_id: score for score in _scores_for_week(db, term.id, week - 1, class_id)} if week > 1 else {}
    counts = {key: 0 for _a, _b, key, _label in MOVEMENT_PAIRS}
    for student_id, score in current.items():
        prev = previous.get(student_id)
        if prev is None or prev.category == score.category:
            continue
        for source, target, key, _label in MOVEMENT_PAIRS:
            if prev.category == source and score.category == target:
                counts[key] += 1
    pairs = [
        {"key": key, "label": label, "count": counts[key], "from": source, "to": target}
        for source, target, key, label in MOVEMENT_PAIRS
    ]
    worsened = counts["low_to_medium"] + counts["medium_to_high"] + counts["low_to_high"]
    improved = counts["high_to_medium"] + counts["medium_to_low"] + counts["high_to_low"]
    return {
        "week": week,
        "pairs": pairs,
        "summary": (
            f"Between week {week - 1} and week {week}, {worsened} students moved into a higher band "
            f"and {improved} moved into a lower band."
            if week > 1
            else "Week 1 has no earlier week to compare."
        ),
        "worsened": worsened,
        "improved": improved,
    }


def attention_list(db: Session, class_id: int | None, limit: int = 8) -> dict:
    term = get_current_term(db)
    week = current_data_week(db, term)
    scores = _scores_for_week(db, term.id, week, class_id)
    scores.sort(key=lambda score: (-score.total_score, score.student.full_name))
    return {
        "week": week,
        "students": [student_brief(score.student, score.student.class_group, score) for score in scores[:limit]],
    }


def list_students(
    db: Session,
    search: str | None,
    class_id: int | None,
    category: str | None,
    page: int,
    page_size: int,
) -> dict:
    term = get_current_term(db)
    week = current_data_week(db, term)
    query = db.query(Student).join(SchoolClass, Student.class_id == SchoolClass.id).options(joinedload(Student.class_group))
    if class_id:
        query = query.filter(Student.class_id == class_id)
    if search:
        like = f"%{search.strip()}%"
        query = query.filter((Student.full_name.ilike(like)) | (Student.student_code.ilike(like)))
    students = query.order_by(Student.full_name).all()
    score_map = {
        score.student_id: score
        for score in _scores_for_week(db, term.id, week, class_id)
    }
    rows = []
    for student in students:
        score = score_map.get(student.id)
        if category and (score is None or score.category != category):
            continue
        rows.append(student_brief(student, student.class_group, score))
    total = len(rows)
    start = max(page - 1, 0) * page_size
    return {
        "week": week,
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": rows[start : start + page_size],
    }


def risk_analysis(
    db: Session,
    sort: str,
    category: str | None,
    class_id: int | None,
    search: str | None,
    view: str | None,
) -> dict:
    term = get_current_term(db)
    week = current_data_week(db, term)
    current = _scores_for_week(db, term.id, week, class_id)
    previous = {score.student_id: score for score in _scores_for_week(db, term.id, week - 1, class_id)} if week > 1 else {}
    rows = []
    needle = (search or "").strip().lower()
    for score in current:
        student = score.student
        if category and score.category != category:
            continue
        if needle and needle not in student.full_name.lower() and needle not in student.student_code.lower():
            continue
        previous_score = previous.get(student.id)
        if view == "improving" and score.trend != "improving":
            continue
        if view == "newly_high":
            if score.category != "high":
                continue
            if previous_score is not None and previous_score.category == "high":
                continue
        item = student_brief(student, student.class_group, score)
        if previous_score is not None and previous_score.category != score.category:
            item["category_change"] = (
                f"Moved from {previous_score.category} risk to {score.category} risk "
                f"between week {week - 1} and week {week}."
            )
        rows.append(item)

    if sort == "fastest_decline":
        rows.sort(key=lambda item: (item["score_change"] is None, -(item["score_change"] or 0), -item["score"]))
    elif sort == "improving":
        rows.sort(key=lambda item: (item["score_change"] is None, item["score_change"] if item["score_change"] is not None else 0, item["full_name"]))
    else:
        rows.sort(key=lambda item: (-item["score"], item["full_name"]))

    settings = get_settings_dict(db)
    counts = {"low": 0, "medium": 0, "high": 0}
    for score in current:
        if score.category in counts:
            counts[score.category] += 1
    return {
        "week": week,
        "total": len(rows),
        "counts": counts,
        "thresholds": {
            "low_max": settings["category_bands"][0]["max_inclusive"],
            "medium_max": settings["category_bands"][1]["max_inclusive"],
            "window_weeks": settings["recent_window_weeks"],
        },
        "students": rows,
    }


def semester_replay(db: Session, week: int, class_id: int | None) -> dict:
    term = get_current_term(db)
    week = max(1, min(term.total_weeks, week))
    current = _scores_for_week(db, term.id, week, class_id)
    previous = {score.student_id: score.category for score in _scores_for_week(db, term.id, week - 1, class_id)} if week > 1 else {}
    counts = _count_categories(current)
    students = [student_brief(score.student, score.student.class_group, score) for score in current]
    students.sort(key=lambda item: (-(item["score"] or 0), item["full_name"]))
    rank = {"low": 0, "medium": 1, "high": 2}
    newly = []
    for item in students:
        before = previous.get(item["id"])
        if before is None:
            if item["category"] != "low":
                newly.append(item)
            continue
        if rank.get(item["category"], 0) > rank.get(before, 0):
            newly.append(item)

    spotlight_student = (
        db.query(Student)
        .options(joinedload(Student.class_group))
        .filter(Student.full_name == SPOTLIGHT_NAME)
        .one_or_none()
    )
    spotlight = None
    if spotlight_student is not None:
        scores = (
            db.query(WeeklyRiskScore)
            .options(joinedload(WeeklyRiskScore.factors))
            .filter_by(student_id=spotlight_student.id, term_id=term.id)
            .all()
        )
        ordered = sorted(_unique_scores(scores), key=lambda score: score.week_number)
        timeline = timeline_from_scores(ordered)
        focus = next((score for score in ordered if score.week_number == week), None)
        visible = [row for row in timeline if row["week"] <= week]
        spotlight = {
            "student": student_brief(spotlight_student, spotlight_student.class_group, focus),
            "strip": [
                {"week": row["week"], "category": row["category"], "score": row["score"]}
                for row in timeline
            ],
            "explanation": early_warning_text(spotlight_student.full_name, visible, term.total_weeks),
            "first_flag_week": next((row["week"] for row in timeline if row["category"] != "low"), None),
            "first_high_week": next((row["week"] for row in timeline if row["category"] == "high"), None),
        }
    return {
        "term": term_public(term, week),
        "week": week,
        "total_weeks": term.total_weeks,
        "counts": counts,
        "students": students,
        "newly_flagged": newly,
        "movement": risk_movement(db, class_id, week),
        "spotlight": spotlight,
    }


def classes_payload(db: Session) -> list[dict]:
    rows = db.query(SchoolClass).order_by(SchoolClass.code).all()
    return [
        {"id": row.id, "code": row.code, "name": row.name, "department": row.department}
        for row in rows
    ]


def ensure_known_category(value: str | None) -> str | None:
    if value is None or value == "":
        return None
    if value not in {"low", "medium", "high"}:
        raise ValueError("Risk category must be low, medium, or high.")
    return value


def category_name(score: int, settings: dict) -> str:
    return category_for(score, settings)
