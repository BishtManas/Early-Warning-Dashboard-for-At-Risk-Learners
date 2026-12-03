"""Transparent risk score for teachers.

The score adds three parts: attendance (up to 35), missed assignments
(up to 25), and recent test average (up to 40). Each part uses fixed bands.
A teacher can read exactly which band fired and how many points it added.

This is a screening aid. It is not a diagnosis and it does not say that a
student will fail.
"""

from __future__ import annotations

import copy
from typing import Any

DISCLAIMER = (
    "This is a support-oriented screening score for authorised staff. "
    "It is not a diagnosis, a public label, or a prediction that a student will fail. "
    "Use it to decide who may need a conversation, then rely on your own judgment."
)

DEFAULT_SETTINGS: dict[str, Any] = {
    "recent_window_weeks": 4,
    "trend_threshold": 5,
    "attendance_bands": [
        {"min_inclusive": 85, "points": 0},
        {"min_inclusive": 75, "points": 10},
        {"min_inclusive": 60, "points": 22},
        {"min_inclusive": 0, "points": 35},
    ],
    "missed_bands": [
        {"max_inclusive": 10, "points": 0},
        {"max_inclusive": 25, "points": 8},
        {"max_inclusive": 40, "points": 16},
        {"max_inclusive": 100, "points": 25},
    ],
    "test_bands": [
        {"min_inclusive": 75, "points": 0},
        {"min_inclusive": 60, "points": 12},
        {"min_inclusive": 45, "points": 25},
        {"min_inclusive": 0, "points": 40},
    ],
    "category_bands": [
        {"max_inclusive": 29, "label": "low"},
        {"max_inclusive": 59, "label": "medium"},
        {"max_inclusive": 100, "label": "high"},
    ],
    "significant_risk_increase": 15,
    "significant_attendance_drop": 10,
    "significant_test_drop": 10,
    "significant_assignment_drop": 15,
}

MAX_FACTOR_POINTS = {"attendance": 35, "assignment": 25, "test": 40}


def _round(value: float) -> float:
    return round(float(value) + 0.0, 1)


def attendance_band(percent: float, settings: dict[str, Any]) -> dict[str, Any]:
    bands = sorted(settings["attendance_bands"], key=lambda band: band["min_inclusive"], reverse=True)
    for band in bands:
        if percent + 1e-9 >= band["min_inclusive"]:
            return band
    return bands[-1]


def missed_band(missed_percent: float, settings: dict[str, Any]) -> dict[str, Any]:
    bands = sorted(settings["missed_bands"], key=lambda band: band["max_inclusive"])
    for band in bands:
        if missed_percent <= band["max_inclusive"] + 1e-9:
            return band
    return bands[-1]


def test_band(average: float, settings: dict[str, Any]) -> dict[str, Any]:
    bands = sorted(settings["test_bands"], key=lambda band: band["min_inclusive"], reverse=True)
    for band in bands:
        if average + 1e-9 >= band["min_inclusive"]:
            return band
    return bands[-1]


def category_for(score: float, settings: dict[str, Any] | None = None) -> str:
    settings = settings or DEFAULT_SETTINGS
    bands = sorted(settings["category_bands"], key=lambda band: band["max_inclusive"])
    for band in bands:
        if score <= band["max_inclusive"] + 1e-9:
            return str(band["label"])
    return str(bands[-1]["label"])


def trend_for(current: float, previous: float | None, settings: dict[str, Any] | None = None) -> str:
    if previous is None:
        return "stable"
    threshold = float((settings or DEFAULT_SETTINGS)["trend_threshold"])
    delta = current - previous
    if delta >= threshold:
        return "declining"
    if delta <= -threshold:
        return "improving"
    return "stable"


def _attendance_text(percent: float, points: int, window: int, band: dict[str, Any]) -> str:
    return (
        f"Attendance averaged {percent:.0f}% over the last {window} week{'s' if window != 1 else ''}. "
        f"That is in the band from {band['min_inclusive']:.0f}% upward, "
        f"so attendance adds {points} of {MAX_FACTOR_POINTS['attendance']} risk points."
    )


def _missed_text(missed: float, points: int, window: int, band: dict[str, Any]) -> str:
    return (
        f"The student missed {missed:.0f}% of assignments over the last {window} week{'s' if window != 1 else ''}. "
        f"That is within the band up to {band['max_inclusive']:.0f}% missed, "
        f"so assignments add {points} of {MAX_FACTOR_POINTS['assignment']} risk points."
    )


def _test_text(average: float, points: int, window: int, band: dict[str, Any]) -> str:
    return (
        f"The average of tests in the last {window} week{'s' if window != 1 else ''} is {average:.0f}. "
        f"That is in the band from {band['min_inclusive']:.0f} upward, "
        f"so test performance adds {points} of {MAX_FACTOR_POINTS['test']} risk points."
    )


def suggestions_for(attendance_points: int, assignment_points: int, test_points: int) -> list[str]:
    actions: list[str] = []
    if attendance_points >= 22:
        actions.append("Schedule a mentor conversation about what is making attendance difficult.")
        actions.append("Consider a parent or guardian meeting if absences continue.")
    elif attendance_points > 0:
        actions.append("Check in about recent absences before they become a pattern.")
    if assignment_points >= 16:
        actions.append("Offer assignment support and a short plan for the missing work.")
    elif assignment_points > 0:
        actions.append("Review which assignments were missed and agree a catch-up date.")
    if test_points >= 25:
        actions.append("Arrange extra classes on the topics from the recent low scores.")
        actions.append("Recommend academic counseling and a weekly study plan.")
    elif test_points > 0:
        actions.append("Review the recent tests together and focus on the weakest topics.")
    if not actions:
        actions.append("No extra support is indicated by this screening score. Continue regular monitoring.")
    return actions


def score_metrics(
    attendance_pct: float,
    missed_pct: float,
    test_avg: float,
    settings: dict[str, Any] | None = None,
    window: int | None = None,
) -> dict[str, Any]:
    settings = settings or DEFAULT_SETTINGS
    window = int(window or settings["recent_window_weeks"])
    att_band = attendance_band(attendance_pct, settings)
    miss_band = missed_band(missed_pct, settings)
    tst_band = test_band(test_avg, settings)
    att_points = int(att_band["points"])
    asg_points = int(miss_band["points"])
    tst_points = int(tst_band["points"])
    total = att_points + asg_points + tst_points
    factors = [
        {
            "factor": "attendance",
            "points": att_points,
            "max_points": MAX_FACTOR_POINTS["attendance"],
            "metric_value": _round(attendance_pct),
            "metric_label": "Attendance",
            "explanation": _attendance_text(attendance_pct, att_points, window, att_band),
        },
        {
            "factor": "assignment",
            "points": asg_points,
            "max_points": MAX_FACTOR_POINTS["assignment"],
            "metric_value": _round(missed_pct),
            "metric_label": "Assignments missed",
            "explanation": _missed_text(missed_pct, asg_points, window, miss_band),
        },
        {
            "factor": "test",
            "points": tst_points,
            "max_points": MAX_FACTOR_POINTS["test"],
            "metric_value": _round(test_avg),
            "metric_label": "Recent test average",
            "explanation": _test_text(test_avg, tst_points, window, tst_band),
        },
    ]
    reasons = [factor["explanation"] for factor in factors if factor["points"] > 0]
    if not reasons:
        reasons = ["Attendance, assignment completion, and recent test scores are all in the healthy range."]
    return {
        "attendance_percent": _round(attendance_pct),
        "missed_percent": _round(missed_pct),
        "assignment_completion": _round(max(0.0, 100 - missed_pct)),
        "test_average": _round(test_avg),
        "attendance_points": att_points,
        "assignment_points": asg_points,
        "test_points": tst_points,
        "score": total,
        "category": category_for(total, settings),
        "factors": factors,
        "reasons": reasons,
        "suggestions": suggestions_for(att_points, asg_points, tst_points),
        "disclaimer": DISCLAIMER,
    }


def compute_timeline(weeks: list[dict[str, Any]], settings: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """Score every week using only the information known by that week.

    The window is the most recent N weeks, including the current one. Early
    weeks use fewer weeks when a full window is not available yet. Later weeks
    never look into the future, which is what makes the semester replay honest.
    """

    settings = settings or DEFAULT_SETTINGS
    window_n = max(1, int(settings["recent_window_weeks"]))
    ordered = sorted(weeks, key=lambda item: item["week"])
    results: list[dict[str, Any]] = []
    previous_score: float | None = None
    previous_category: str | None = None
    previous_week: int | None = None

    for week in ordered:
        current = int(week["week"])
        window = [item for item in ordered if current - window_n < int(item["week"]) <= current]
        if not window:
            window = [week]
        attendance = sum(float(item["attendance"]) for item in window) / len(window)
        assigned = sum(int(item["assigned"]) for item in window)
        submitted = sum(int(item["submitted"]) for item in window)
        missed = 0.0 if assigned == 0 else (assigned - submitted) / assigned * 100
        tests = [float(item["test_score"]) for item in window if item.get("test_score") is not None]
        test_avg = sum(tests) / len(tests) if tests else 0.0
        scored = score_metrics(attendance, missed, test_avg, settings, window=len(window))
        change = None if previous_score is None else int(scored["score"] - previous_score)
        category_change = None
        if previous_category and previous_category != scored["category"] and previous_week is not None:
            category_change = (
                f"Moved from {previous_category} risk to {scored['category']} risk "
                f"between week {previous_week} and week {current}."
            )
        submitted_now = int(week["submitted"])
        assigned_now = int(week["assigned"])
        weekly_completion = 0.0 if assigned_now == 0 else submitted_now / assigned_now * 100
        results.append(
            {
                **scored,
                "week": current,
                "weekly_attendance": _round(float(week["attendance"])),
                "weekly_assignment_completion": _round(weekly_completion),
                "weekly_submitted": submitted_now,
                "weekly_assigned": assigned_now,
                "weekly_test_score": None if week.get("test_score") is None else _round(float(week["test_score"])),
                "trend": trend_for(scored["score"], previous_score, settings),
                "score_change": change,
                "previous_category": previous_category,
                "category_change": category_change,
                "window_weeks": len(window),
            }
        )
        previous_score = scored["score"]
        previous_category = scored["category"]
        previous_week = current
    return results


def validate_settings(payload: dict[str, Any]) -> dict[str, Any]:
    """Keep the calculator configurable without allowing an impossible scale."""

    settings = copy.deepcopy(DEFAULT_SETTINGS)
    if not isinstance(payload, dict):
        raise ValueError("Settings must be an object.")

    window = int(payload.get("recent_window_weeks", settings["recent_window_weeks"]))
    if window < 1 or window > 16:
        raise ValueError("The recent-week window must be between 1 and 16.")
    settings["recent_window_weeks"] = window

    threshold = float(payload.get("trend_threshold", settings["trend_threshold"]))
    if threshold < 0 or threshold > 40:
        raise ValueError("The trend threshold must be between 0 and 40 points.")
    settings["trend_threshold"] = threshold

    for key, low, high in (
        ("significant_risk_increase", 1, 50),
        ("significant_attendance_drop", 1, 50),
        ("significant_test_drop", 1, 50),
        ("significant_assignment_drop", 1, 50),
    ):
        value = float(payload.get(key, settings[key]))
        if value < low or value > high:
            raise ValueError(f"{key.replace('_', ' ')} must be between {low} and {high}.")
        settings[key] = value

    _validate_min_bands(
        payload.get("attendance_bands", settings["attendance_bands"]),
        "attendance",
        MAX_FACTOR_POINTS["attendance"],
    )
    _validate_min_bands(payload.get("test_bands", settings["test_bands"]), "test", MAX_FACTOR_POINTS["test"])
    _validate_max_bands(
        payload.get("missed_bands", settings["missed_bands"]),
        MAX_FACTOR_POINTS["assignment"],
    )
    _validate_categories(payload.get("category_bands", settings["category_bands"]))

    settings["attendance_bands"] = payload.get("attendance_bands", settings["attendance_bands"])
    settings["test_bands"] = payload.get("test_bands", settings["test_bands"])
    settings["missed_bands"] = payload.get("missed_bands", settings["missed_bands"])
    settings["category_bands"] = payload.get("category_bands", settings["category_bands"])
    return settings


def _validate_min_bands(bands: Any, name: str, max_points: int) -> None:
    if not isinstance(bands, list) or len(bands) < 2:
        raise ValueError(f"Provide at least two {name} bands.")
    mins = []
    for band in bands:
        minimum = float(band["min_inclusive"])
        points = int(band["points"])
        if minimum < 0 or minimum > 100:
            raise ValueError(f"{name.capitalize()} band boundaries must stay between 0 and 100.")
        if points < 0 or points > max_points:
            raise ValueError(f"{name.capitalize()} points must stay between 0 and {max_points}.")
        mins.append(minimum)
    if 0 not in mins:
        raise ValueError(f"One {name} band must start at 0 so every result has a score.")
    if len(set(mins)) != len(mins):
        raise ValueError(f"{name.capitalize()} band boundaries must be unique.")


def _validate_max_bands(bands: Any, max_points: int) -> None:
    if not isinstance(bands, list) or len(bands) < 2:
        raise ValueError("Provide at least two assignment bands.")
    maximums = []
    for band in bands:
        maximum = float(band["max_inclusive"])
        points = int(band["points"])
        if maximum < 0 or maximum > 100:
            raise ValueError("Assignment band boundaries must stay between 0 and 100.")
        if points < 0 or points > max_points:
            raise ValueError(f"Assignment points must stay between 0 and {max_points}.")
        maximums.append(maximum)
    if max(maximums) < 100:
        raise ValueError("One assignment band must reach 100% so every result has a score.")
    if len(set(maximums)) != len(maximums):
        raise ValueError("Assignment band boundaries must be unique.")


def _validate_categories(bands: Any) -> None:
    if not isinstance(bands, list) or len(bands) != 3:
        raise ValueError("Keep exactly three risk categories: low, medium, and high.")
    labels = [band["label"] for band in bands]
    if labels != ["low", "medium", "high"]:
        raise ValueError("Category labels must stay low, medium, then high, so the dashboard stays readable.")
    limits = [float(band["max_inclusive"]) for band in bands]
    if not (0 <= limits[0] < limits[1] < limits[2] == 100):
        raise ValueError("Category cutoffs must increase, and high risk must end at 100.")


def early_warning_text(full_name: str, timeline: list[dict[str, Any]], total_weeks: int) -> str:
    """Describe the first week the calculated score leaves the low band."""

    if not timeline:
        return f"{full_name} does not have enough weekly records for a screening score yet."
    first_flag = next((row for row in timeline if row["category"] != "low"), None)
    first_high = next((row for row in timeline if row["category"] == "high"), None)
    if first_flag is None:
        return (
            f"{full_name} stayed in the low band for all {len(timeline)} recorded weeks. "
            "No early-warning flag was raised."
        )
    reason_text = " ".join(first_flag["reasons"])
    high_sentence = ""
    if first_high is not None:
        high_sentence = f" The score reached high risk in week {first_high['week']}."
    gap = total_weeks - int(first_flag["week"])
    timing = (
        f"{gap} weeks before week {total_weeks}"
        if gap > 0
        else "in the latest recorded week"
    )
    return (
        f"{full_name} was flagged in week {first_flag['week']} ({first_flag['category']} risk), "
        f"{timing}. The warning was triggered by the screening rules, not by a handwritten label. "
        f"{reason_text}{high_sentence}"
    )
