"""Optional extra estimate.

A logistic regression looks at week-5 indicators and estimates whether a
student in this synthetic cohort would be in the high band by week 8.
It is trained on the demo data only. The rule-based score remains the
score teachers should read and explain.
"""

from __future__ import annotations

import math

from sqlalchemy.orm import Session

from app.models import AppSetting, Student, WeeklyRiskScore
from app.services.academics import get_current_term, load_raw_weeks

MODEL_KEY = "risk_model"
NOTE = (
    "Supplementary estimate trained only on this synthetic cohort. "
    "It guesses whether the week-8 score would be high, using week-5 indicators. "
    "It is not a validated predictor and it does not replace the rule-based score."
)


def train_demo_model(db: Session) -> dict:
    try:
        from sklearn.linear_model import LogisticRegression
        from sklearn.preprocessing import StandardScaler
    except Exception as exc:  # pragma: no cover - dependency is installed in this project
        payload = {"available": False, "reason": str(exc), "note": NOTE}
        _save(db, payload)
        return payload

    term = get_current_term(db)
    features = []
    labels = []
    students = db.query(Student).all()
    for student in students:
        raw = {row["week"]: row for row in load_raw_weeks(db, student, term.id)}
        if 1 not in raw or 5 not in raw:
            continue
        week5 = (
            db.query(WeeklyRiskScore)
            .filter_by(student_id=student.id, term_id=term.id, week_number=5)
            .one_or_none()
        )
        week8 = (
            db.query(WeeklyRiskScore)
            .filter_by(student_id=student.id, term_id=term.id, week_number=8)
            .one_or_none()
        )
        if week5 is None or week8 is None:
            continue
        features.append(
            [
                week5.attendance_percent,
                week5.missed_assignment_percent,
                week5.test_average,
                raw[5]["attendance"] - raw[1]["attendance"],
                (raw[5]["test_score"] or 0) - (raw[1]["test_score"] or 0),
            ]
        )
        labels.append(1 if week8.category == "high" else 0)

    if len(features) < 12 or len(set(labels)) < 2:
        payload = {"available": False, "reason": "Not enough variety to fit a demo model.", "note": NOTE}
        _save(db, payload)
        return payload

    scaler = StandardScaler()
    scaled = scaler.fit_transform(features)
    classifier = LogisticRegression(max_iter=500)
    classifier.fit(scaled, labels)
    agreement = float(classifier.score(scaled, labels))
    payload = {
        "available": True,
        "feature_names": [
            "week5_attendance",
            "week5_missed_assignments",
            "week5_test_average",
            "attendance_change_from_week1",
            "test_change_from_week1",
        ],
        "mean": [float(value) for value in scaler.mean_],
        "scale": [float(value if value else 1) for value in scaler.scale_],
        "coefficients": [float(value) for value in classifier.coef_[0]],
        "intercept": float(classifier.intercept_[0]),
        "training_agreement": round(agreement, 3),
        "samples": len(labels),
        "positives": int(sum(labels)),
        "note": NOTE,
    }
    _save(db, payload)
    return payload


def predict_student(db: Session, student: Student) -> dict | None:
    row = db.query(AppSetting).filter(AppSetting.key == MODEL_KEY).one_or_none()
    if row is None or not row.value or not row.value.get("available"):
        return None
    model = row.value
    term = get_current_term(db)
    raw = {item["week"]: item for item in load_raw_weeks(db, student, term.id)}
    if 1 not in raw or 5 not in raw:
        return None
    week5 = (
        db.query(WeeklyRiskScore)
        .filter_by(student_id=student.id, term_id=term.id, week_number=5)
        .one_or_none()
    )
    if week5 is None:
        return None
    values = [
        week5.attendance_percent,
        week5.missed_assignment_percent,
        week5.test_average,
        raw[5]["attendance"] - raw[1]["attendance"],
        (raw[5]["test_score"] or 0) - (raw[1]["test_score"] or 0),
    ]
    scaled = []
    for value, mean, scale in zip(values, model["mean"], model["scale"]):
        scaled.append((value - mean) / (scale or 1))
    zed = model["intercept"] + sum(coef * value for coef, value in zip(model["coefficients"], scaled))
    probability = 1 / (1 + math.exp(-zed))
    return {
        "probability_high_by_week_8": round(probability, 3),
        "training_agreement": model.get("training_agreement"),
        "samples": model.get("samples"),
        "note": model.get("note", NOTE),
    }


def _save(db: Session, payload: dict) -> None:
    row = db.query(AppSetting).filter(AppSetting.key == MODEL_KEY).one_or_none()
    if row is None:
        db.add(AppSetting(key=MODEL_KEY, value=payload))
    else:
        row.value = payload
    db.flush()
