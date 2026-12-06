"""Build staff alerts from stored scores. Students never receive these."""

from __future__ import annotations

from datetime import date, datetime, timedelta

from sqlalchemy.orm import Session, joinedload

from app.models import Intervention, Notification, Student, User, WeeklyRiskScore
from app.services.academics import get_current_term, get_settings_dict, score_to_dict, week_start_for
from app.utils.constants import SPOTLIGHT_NAME


def _stamp(day: date) -> datetime:
    return datetime.combine(day, datetime.min.time())


def rebuild_notifications(db: Session) -> int:
    term = get_current_term(db)
    settings = get_settings_dict(db)
    week = term.total_weeks
    latest = (
        db.query(WeeklyRiskScore.week_number)
        .filter(WeeklyRiskScore.term_id == term.id)
        .order_by(WeeklyRiskScore.week_number.desc())
        .limit(1)
        .scalar()
    )
    if latest:
        week = int(latest)
    users = db.query(User).filter(User.role.in_(("admin", "teacher"))).all()
    db.query(Notification).delete(synchronize_session=False)
    db.flush()
    if not users:
        return 0

    scores = (
        db.query(WeeklyRiskScore)
        .options(joinedload(WeeklyRiskScore.factors), joinedload(WeeklyRiskScore.student))
        .filter(WeeklyRiskScore.term_id == term.id)
        .all()
    )
    by_student: dict[int, dict[int, WeeklyRiskScore]] = {}
    unique = {}
    for score in scores:
        unique[score.id] = score
    for score in unique.values():
        by_student.setdefault(score.student_id, {})[score.week_number] = score

    drafts: list[dict] = []
    for student_id, weeks in by_student.items():
        current = weeks.get(week)
        previous = weeks.get(week - 1)
        if current is None:
            continue
        student = current.student
        payload = score_to_dict(current)
        suggestion = payload["suggestions"][0] if payload["suggestions"] else "Review the student's weekly record."
        entered_high_week = None
        ordered = [weeks[number] for number in sorted(weeks)]
        last_category = None
        for score in ordered:
            if score.category == "high" and last_category != "high":
                entered_high_week = score.week_number
            last_category = score.category
        if current.category == "high" and entered_high_week is not None:
            drafts.append(
                {
                    "student": student,
                    "alert_type": "high_risk",
                    "title": f"{student.full_name} is in the high-risk band",
                    "message": (
                        f"{student.full_name} ({student.student_code}) entered high risk in week {entered_high_week} "
                        f"and is still there in week {week}. Current screening score: {current.total_score}/100."
                    ),
                    "risk_level": "high",
                    "suggested_action": suggestion,
                    "when": week_start_for(term, entered_high_week),
                    "dedupe_key": f"high_risk:{student.id}:{entered_high_week}",
                    "unread": True,
                }
            )
        if previous is not None:
            prev_payload = score_to_dict(previous)
            att_drop = (prev_payload["weekly_attendance"] or 0) - (payload["weekly_attendance"] or 0)
            asg_drop = (prev_payload["weekly_assignment_completion"] or 0) - (
                payload["weekly_assignment_completion"] or 0
            )
            prev_test = prev_payload["weekly_test_score"]
            curr_test = payload["weekly_test_score"]
            test_drop = 0 if prev_test is None or curr_test is None else prev_test - curr_test
            if att_drop >= float(settings["significant_attendance_drop"]):
                drafts.append(
                    _drop_draft(
                        student,
                        "attendance_drop",
                        "Attendance dropped",
                        f"Weekly attendance fell by {att_drop:.0f} points, from {prev_payload['weekly_attendance']:.0f}% to {payload['weekly_attendance']:.0f}%.",
                        payload,
                        suggestion,
                        week_start_for(term, week),
                    )
                )
            if asg_drop >= float(settings["significant_assignment_drop"]):
                drafts.append(
                    _drop_draft(
                        student,
                        "assignment_drop",
                        "Assignment completion dropped",
                        f"Weekly assignment completion fell by {asg_drop:.0f} points, from {prev_payload['weekly_assignment_completion']:.0f}% to {payload['weekly_assignment_completion']:.0f}%.",
                        payload,
                        suggestion,
                        week_start_for(term, week),
                    )
                )
            if test_drop >= float(settings["significant_test_drop"]):
                drafts.append(
                    _drop_draft(
                        student,
                        "test_drop",
                        "Test performance dropped",
                        f"The weekly test fell by {test_drop:.0f} points, from {prev_test:.0f} to {curr_test:.0f}.",
                        payload,
                        suggestion,
                        week_start_for(term, week),
                    )
                )
            if (current.score_change or 0) >= float(settings["significant_risk_increase"]):
                drafts.append(
                    _drop_draft(
                        student,
                        "risk_increase",
                        "Risk score increased",
                        f"The screening score rose by {current.score_change} points to {current.total_score}/100.",
                        payload,
                        suggestion,
                        week_start_for(term, week),
                    )
                )

    today = date.today()
    interventions = (
        db.query(Intervention)
        .options(joinedload(Intervention.student))
        .filter(Intervention.status != "completed", Intervention.follow_up_date.is_not(None))
        .all()
    )
    seen_follow = set()
    for intervention in interventions:
        if intervention.id in seen_follow or intervention.follow_up_date is None:
            continue
        seen_follow.add(intervention.id)
        days = (intervention.follow_up_date - today).days
        if days > 7:
            continue
        student = intervention.student
        if days < 0:
            title = "Intervention follow-up is overdue"
            when_text = f"{abs(days)} days ago"
        elif days == 0:
            title = "Intervention follow-up is today"
            when_text = "today"
        else:
            title = "Intervention follow-up is approaching"
            when_text = f"in {days} days"
        latest_score = by_student.get(student.id, {}).get(week)
        risk_level = latest_score.category if latest_score else None
        drafts.append(
            {
                "student": student,
                "alert_type": "follow_up",
                "title": title,
                "message": (
                    f"Follow-up for {student.full_name} ({student.student_code}) was set for "
                    f"{intervention.follow_up_date.isoformat()} ({when_text}). "
                    f"Status: {intervention.status.replace('_', ' ')}."
                ),
                "risk_level": risk_level,
                "suggested_action": "Open the intervention and record what happened at the follow-up.",
                "when": intervention.follow_up_date,
                "dedupe_key": f"follow_up:{intervention.id}",
                "unread": True,
            }
        )

    created = 0
    for user in users:
        for draft in drafts:
            db.add(
                Notification(
                    user_id=user.id,
                    student_id=draft["student"].id,
                    alert_type=draft["alert_type"],
                    title=draft["title"],
                    message=draft["message"],
                    risk_level=draft["risk_level"],
                    suggested_action=draft["suggested_action"],
                    is_read=not draft["unread"],
                    dedupe_key=draft["dedupe_key"],
                    created_at=_stamp(draft["when"]),
                    updated_at=_stamp(draft["when"]),
                )
            )
            created += 1
    db.flush()
    return created


def _drop_draft(student: Student, alert_type: str, title: str, detail: str, payload: dict, suggestion: str, when: date) -> dict:
    return {
        "student": student,
        "alert_type": alert_type,
        "title": f"{title}: {student.full_name}",
        "message": f"{student.full_name} ({student.student_code}). {detail}",
        "risk_level": payload["category"],
        "suggested_action": suggestion,
        "when": when,
        "dedupe_key": f"{alert_type}:{student.id}:{when.isoformat()}",
        "unread": True,
    }


def notification_to_dict(item: Notification) -> dict:
    student = item.student
    return {
        "id": item.id,
        "alert_type": item.alert_type,
        "title": item.title,
        "message": item.message,
        "risk_level": item.risk_level,
        "suggested_action": item.suggested_action,
        "is_read": item.is_read,
        "created_at": item.created_at.isoformat() if item.created_at else None,
        "student_id": student.id if student else None,
        "student_name": student.full_name if student else None,
        "student_code": student.student_code if student else None,
        "spotlight": bool(student and student.full_name == SPOTLIGHT_NAME),
    }


def unread_window_note() -> str:
    return "Alerts are visible only to signed-in staff. They are not shown to students."
