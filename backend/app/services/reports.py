"""Shared report tables for the on-screen preview, CSV, and PDF."""

from __future__ import annotations

import csv
import io
from datetime import date, datetime

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from app.models import Intervention, Student
from app.services.academics import get_current_term, intervention_to_dict, week_number_for, week_start_for
from app.services.analytics import _scores_for_week, risk_movement, student_brief
from app.utils.constants import INTERVENTION_TYPE_LABELS

REPORTS = {
    "class-risk": "Class risk report",
    "high-risk": "High-risk student report",
    "attendance": "Attendance report",
    "assignments": "Assignment submission report",
    "performance": "Academic performance report",
    "interventions": "Intervention effectiveness report",
    "risk-movement": "Weekly risk movement report",
}


def build_report(
    db: Session,
    report_type: str,
    class_id: int | None,
    from_date: date | None,
    to_date: date | None,
) -> dict:
    if report_type not in REPORTS:
        raise ValueError("Unknown report type.")
    term = get_current_term(db)
    start_week = 1 if from_date is None else week_number_for(term, from_date)
    end_week = term.total_weeks if to_date is None else week_number_for(term, to_date)
    if start_week > end_week:
        start_week, end_week = end_week, start_week
    snapshot_week = end_week
    # Use the latest week in the window that actually has scores.
    scores = _scores_for_week(db, term.id, snapshot_week, class_id)
    if not scores:
        scores = _scores_for_week(db, term.id, term.total_weeks, class_id)
        snapshot_week = term.total_weeks
    rows_students = [student_brief(score.student, score.student.class_group, score) for score in scores]
    rows_students.sort(key=lambda item: (-(item["score"] or 0), item["full_name"]))

    title = REPORTS[report_type]
    class_label = "All classes"
    if class_id:
        match = next((item["class_name"] for item in rows_students if item["class_id"] == class_id), None)
        if match is None:
            from app.models import SchoolClass

            school_class = db.get(SchoolClass, class_id)
            class_label = school_class.name if school_class else "Selected class"
        else:
            class_label = match
    window = f"Weeks {start_week}–{end_week} · snapshot week {snapshot_week} · {class_label}"

    if report_type == "high-risk":
        rows_students = [item for item in rows_students if item["category"] == "high"]
        columns = _student_columns()
        summary = f"{len(rows_students)} students are in the high band in week {snapshot_week}."
        data_rows = [_student_values(item) for item in rows_students]
    elif report_type == "attendance":
        columns = [
            ("student", "Student"),
            ("student_code", "Student ID"),
            ("class_name", "Class"),
            ("attendance_percent", "Recent attendance %"),
            ("category", "Risk"),
        ]
        summary = f"Recent attendance uses the same {snapshot_week and 'screening window'} as the risk score, for week {snapshot_week}."
        summary = (
            f"Attendance below is the screening window used for the week {snapshot_week} score, "
            f"not a single lesson."
        )
        data_rows = [
            [item["full_name"], item["student_code"], item["class_name"], item["attendance_percent"], _label(item["category"])]
            for item in sorted(rows_students, key=lambda row: row["attendance_percent"] or 0)
        ]
    elif report_type == "assignments":
        columns = [
            ("student", "Student"),
            ("student_code", "Student ID"),
            ("class_name", "Class"),
            ("assignment_completion", "Recent completion %"),
            ("assignment_points", "Assignment points"),
            ("category", "Risk"),
        ]
        summary = f"Assignment completion in the screening window at week {snapshot_week}."
        data_rows = [
            [
                item["full_name"],
                item["student_code"],
                item["class_name"],
                item["assignment_completion"],
                item["assignment_points"],
                _label(item["category"]),
            ]
            for item in sorted(rows_students, key=lambda row: row["assignment_completion"] or 0)
        ]
    elif report_type == "performance":
        columns = [
            ("student", "Student"),
            ("student_code", "Student ID"),
            ("class_name", "Class"),
            ("test_average", "Recent test average"),
            ("test_points", "Test points"),
            ("category", "Risk"),
        ]
        summary = f"Recent test averages at week {snapshot_week}."
        data_rows = [
            [
                item["full_name"],
                item["student_code"],
                item["class_name"],
                item["test_average"],
                item["test_points"],
                _label(item["category"]),
            ]
            for item in sorted(rows_students, key=lambda row: row["test_average"] or 0)
        ]
    elif report_type == "interventions":
        columns = [
            ("student", "Student"),
            ("student_code", "Student ID"),
            ("type", "Type"),
            ("date", "Date"),
            ("status", "Status"),
            ("outcome", "Observed change"),
            ("risk_change", "Risk score change"),
        ]
        interventions = (
            db.query(Intervention)
            .join(Student)
            .filter(Intervention.intervention_date >= week_start_for(term, start_week))
            .order_by(Intervention.intervention_date.desc())
        )
        if class_id:
            interventions = interventions.filter(Student.class_id == class_id)
        if to_date is not None:
            interventions = interventions.filter(Intervention.intervention_date <= to_date)
        loaded = interventions.all()
        data_rows = []
        observed = 0
        for intervention in loaded:
            payload = intervention_to_dict(db, intervention, term)
            evaluation = payload["evaluation"]
            risk_change = ""
            if evaluation.get("evaluable"):
                observed += 1
                risk_change = evaluation["deltas"]["risk_score"]
            data_rows.append(
                [
                    payload["student_name"],
                    payload["student_code"],
                    payload["intervention_label"],
                    payload["intervention_date"],
                    payload["status"].replace("_", " "),
                    evaluation["message"],
                    risk_change,
                ]
            )
        summary = (
            f"{len(data_rows)} interventions in this window. "
            f"{observed} have later academic records. "
            "A change after an intervention is an observation, not proof of cause."
        )
    elif report_type == "risk-movement":
        movement = risk_movement(db, class_id, snapshot_week)
        columns = [("movement", "Movement"), ("count", "Students")]
        data_rows = [[pair["label"], pair["count"]] for pair in movement["pairs"]]
        summary = movement["summary"]
    else:
        columns = _student_columns()
        high = sum(1 for item in rows_students if item["category"] == "high")
        medium = sum(1 for item in rows_students if item["category"] == "medium")
        low = sum(1 for item in rows_students if item["category"] == "low")
        summary = (
            f"{len(rows_students)} students in week {snapshot_week}: "
            f"{high} high, {medium} medium, {low} low. "
            "Scores are a screening aid for staff, not a judgment of ability."
        )
        data_rows = [_student_values(item) for item in rows_students]

    return {
        "type": report_type,
        "title": title,
        "summary": summary,
        "window": window,
        "generated_at": datetime.utcnow().isoformat(timespec="minutes"),
        "columns": [{"key": key, "label": label} for key, label in columns],
        "rows": data_rows,
    }


def report_csv(report: dict) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow([report["title"]])
    writer.writerow([report["window"]])
    writer.writerow([report["summary"]])
    writer.writerow([])
    writer.writerow([column["label"] for column in report["columns"]])
    for row in report["rows"]:
        writer.writerow([_csv_safe(value) for value in row])
    return buffer.getvalue()


def report_pdf(report: dict) -> bytes:
    buffer = io.BytesIO()
    document = SimpleDocTemplate(buffer, pagesize=landscape(A4), title=report["title"])
    styles = getSampleStyleSheet()
    story = [
        Paragraph(report["title"], styles["Title"]),
        Paragraph(report["window"], styles["Normal"]),
        Spacer(1, 8),
        Paragraph(report["summary"], styles["Normal"]),
        Spacer(1, 12),
    ]
    header = [column["label"] for column in report["columns"]]
    table_data = [header] + [["" if value is None else str(value) for value in row] for row in report["rows"]]
    table = Table(table_data, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#312e81")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("BACKGROUND", (0, 1), (-1, -1), colors.white),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#e2e8f0")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 4),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(table)
    story.append(Spacer(1, 12))
    story.append(
        Paragraph(
            "Staff use only. Risk bands are a screening aid and must not be shown to students as labels.",
            styles["Italic"],
        )
    )
    document.build(story)
    return buffer.getvalue()


def _student_columns() -> list[tuple[str, str]]:
    return [
        ("student", "Student"),
        ("student_code", "Student ID"),
        ("class_name", "Class"),
        ("attendance_percent", "Attendance %"),
        ("assignment_completion", "Assignments %"),
        ("test_average", "Test average"),
        ("score", "Risk score"),
        ("category", "Risk level"),
        ("trend", "Movement"),
    ]


def _student_values(item: dict) -> list:
    return [
        item["full_name"],
        item["student_code"],
        item["class_name"],
        item["attendance_percent"],
        item["assignment_completion"],
        item["test_average"],
        item["score"],
        _label(item["category"]),
        _label(item["trend"]),
    ]


def _label(value: str | None) -> str:
    if not value:
        return ""
    return value.replace("_", " ").capitalize()


def _csv_safe(value) -> str:
    text = "" if value is None else str(value)
    if text.startswith(("=", "+", "-", "@")):
        return "'" + text
    return text


def template_csv() -> str:
    return (
        "student_code,full_name,email,class_code,enrollment_date,week,attendance_percent,assignments_assigned,assignments_submitted,test_score\n"
        "SAMPLE-001,Sample Student,sample.student@school.edu,CS-A,2026-08-03,1,93,2,2,84\n"
        "SAMPLE-001,Sample Student,sample.student@school.edu,CS-A,2026-08-03,2,91,2,2,80\n"
    )


# Imported for type checkers that look at labels used by intervention reports.
_ = INTERVENTION_TYPE_LABELS
