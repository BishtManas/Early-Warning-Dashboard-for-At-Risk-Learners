from collections import Counter

from app.services.data_generator import generate_cohort
from app.services.risk_engine import category_for, compute_timeline, score_metrics


def test_band_boundaries():
    assert score_metrics(85, 0, 80)["attendance_points"] == 0
    assert score_metrics(84.9, 0, 80)["attendance_points"] == 10
    assert score_metrics(75, 0, 80)["attendance_points"] == 10
    assert score_metrics(74.9, 0, 80)["attendance_points"] == 22
    assert score_metrics(60, 0, 80)["attendance_points"] == 22
    assert score_metrics(59.9, 0, 80)["attendance_points"] == 35
    assert score_metrics(100, 10, 80)["assignment_points"] == 0
    assert score_metrics(100, 11, 80)["assignment_points"] == 8
    assert score_metrics(100, 25, 80)["assignment_points"] == 8
    assert score_metrics(100, 26, 80)["assignment_points"] == 16
    assert score_metrics(100, 40, 80)["assignment_points"] == 16
    assert score_metrics(100, 40.1, 80)["assignment_points"] == 25
    assert score_metrics(100, 0, 75)["test_points"] == 0
    assert score_metrics(100, 0, 74.9)["test_points"] == 12
    assert score_metrics(100, 0, 60)["test_points"] == 12
    assert score_metrics(100, 0, 59.9)["test_points"] == 25
    assert score_metrics(100, 0, 45)["test_points"] == 25
    assert score_metrics(100, 0, 44.9)["test_points"] == 40
    assert category_for(29) == "low"
    assert category_for(30) == "medium"
    assert category_for(59) == "medium"
    assert category_for(60) == "high"


def test_score_never_exceeds_100_and_explains_points():
    result = score_metrics(40, 80, 30)
    assert result["score"] == 100
    assert result["attendance_points"] == 35
    assert result["assignment_points"] == 25
    assert result["test_points"] == 40
    assert result["factors"]
    assert "screening" in result["disclaimer"].lower()
    assert any("mentor" in item.lower() or "guardian" in item.lower() for item in result["suggestions"])


def test_rahul_is_flagged_before_the_crisis_and_later_recovers():
    cohort = generate_cohort()
    rahul = next(student for student in cohort["students"] if student["full_name"] == "Rahul Sharma")
    timeline = compute_timeline(rahul["weeks"])
    categories = [row["category"] for row in timeline]
    assert categories[:4] == ["low", "low", "low", "low"]
    assert categories[4] == "medium"
    assert categories[5] == "high"
    assert categories[7] == "high"
    assert categories[11] == "low"
    assert timeline[4]["score"] < 60
    assert timeline[5]["score"] >= 60
    assert timeline[5]["score_change"] > 0
    assert "week 5" in timeline[4]["category_change"] or "week 5" in (timeline[4]["category_change"] or "")
    assert any(row["trend"] == "improving" for row in timeline[8:])


def test_cohort_has_distinct_outcomes():
    cohort = generate_cohort()
    assert len(cohort["students"]) >= 60
    codes = [student["student_code"] for student in cohort["students"]]
    assert len(codes) == len(set(codes))
    counts = Counter()
    patterns = Counter()
    for student in cohort["students"]:
        patterns[student["pattern"]] += 1
        timeline = compute_timeline(student["weeks"])
        counts[timeline[-1]["category"]] += 1
        assert len(student["weeks"]) == 14
    assert counts["low"] >= 15
    assert counts["medium"] >= 8
    assert counts["high"] >= 5
    assert patterns["scripted_recovery"] == 1
    assert patterns["high"] >= 15
    improving = 0
    for student in cohort["students"]:
        timeline = compute_timeline(student["weeks"])
        if timeline[-1]["trend"] == "improving":
            improving += 1
    assert improving >= 3
