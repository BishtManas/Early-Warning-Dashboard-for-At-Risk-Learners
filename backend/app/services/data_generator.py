"""Synthetic cohort with distinct academic patterns.

The numbers are generated, then the normal risk engine scores them. Nothing in
this file writes a risk label directly. Rahul Sharma's weeks are fixed so the
semester replay has one clear early-warning story.
"""

from __future__ import annotations

import math
from datetime import date, timedelta

import numpy as np

from app.utils.constants import ASSIGNMENTS_PER_WEEK, CLASSES_HELD_PER_WEEK

TERM_NAME = "Odd Semester 2026–27"
TERM_START = date(2026, 8, 3)
TERM_END = date(2026, 12, 20)
TOTAL_WEEKS = 14

CLASS_DEFS = [
    {"code": "CS-A", "name": "Computer Science · Section A", "department": "Computer Science"},
    {"code": "CS-B", "name": "Computer Science · Section B", "department": "Computer Science"},
    {"code": "EC-A", "name": "Electronics · Section A", "department": "Electronics"},
    {"code": "ME-A", "name": "Mechanical · Section A", "department": "Mechanical"},
]

# Eighteen students in each class. Counts across classes match the patterns
# described in the project brief.
CLASS_PATTERNS = {
    "CS-A": [
        "scripted_recovery",
        "recovery",
        "recovery",
        "multiple",
        "multiple",
        "multiple",
        "attendance_decline",
        "attendance_decline",
        "missing_assignments",
        "missing_assignments",
        "test_decline",
        "test_decline",
        "irregular",
        "high",
        "high",
        "high",
        "high",
        "high",
    ],
    "CS-B": [
        "recovery",
        "multiple",
        "multiple",
        "attendance_decline",
        "attendance_decline",
        "attendance_decline",
        "missing_assignments",
        "missing_assignments",
        "missing_assignments",
        "test_decline",
        "test_decline",
        "irregular",
        "irregular",
        "high",
        "high",
        "high",
        "high",
        "high",
    ],
    "EC-A": [
        "recovery",
        "multiple",
        "multiple",
        "multiple",
        "attendance_decline",
        "attendance_decline",
        "attendance_decline",
        "missing_assignments",
        "missing_assignments",
        "test_decline",
        "test_decline",
        "irregular",
        "irregular",
        "high",
        "high",
        "high",
        "high",
        "high",
    ],
    "ME-A": [
        "recovery",
        "multiple",
        "multiple",
        "attendance_decline",
        "attendance_decline",
        "missing_assignments",
        "missing_assignments",
        "missing_assignments",
        "test_decline",
        "test_decline",
        "irregular",
        "high",
        "high",
        "high",
        "high",
        "high",
        "high",
        "high",
    ],
}

NAME_POOL = [
    "Rahul Sharma",
    "Aditi Verma",
    "Imran Qureshi",
    "Sneha Patil",
    "Kabir Malhotra",
    "Ananya Joshi",
    "Vivaan Iyer",
    "Diya Reddy",
    "Arjun Nair",
    "Meera Kapoor",
    "Ishaan Singh",
    "Sara Das",
    "Dev Kulkarni",
    "Aisha Banerjee",
    "Rohan Chopra",
    "Priya Menon",
    "Kunal Ghosh",
    "Nisha Pillai",
    "Aman Bose",
    "Pooja Khan",
    "Vikram Shah",
    "Lakshmi Rao",
    "Nikhil Jain",
    "Anjali Deshmukh",
    "Farhan Siddiqui",
    "Kavya Nambiar",
    "Sanjay Pawar",
    "Riya Bhatt",
    "Harsh Choudhary",
    "Neha Kaur",
    "Aditya Bansal",
    "Shreya Mukherjee",
    "Zoya Ansari",
    "Manav Hegde",
    "Tanvi Shetty",
    "Yash Agarwal",
    "Isha Dutta",
    "Kartik Oberoi",
    "Simran Gill",
    "Omar Farooq",
    "Myra D'Souza",
    "Parth Trivedi",
    "Anika Bose",
    "Rudra Salvi",
    "Kiara Sethi",
    "Ayaan Hashmi",
    "Navya Krishnan",
    "Vihaan Malhotra",
    "Pari Nair",
    "Reyansh Gupta",
    "Aarohi Joshi",
    "Kabir Sen",
    "Myra Iyer",
    "Advait Rao",
    "Inaaya Khan",
    "Shaurya Patil",
    "Anvi Reddy",
    "Devansh Mehta",
    "Siya Kapoor",
    "Arnav Singh",
    "Mishka Jain",
    "Atharv Das",
    "Prisha Nair",
    "Krishna Iyer",
    "Aadhya Menon",
    "Yuvan Shah",
    "Tara Bose",
    "Ritvik Chopra",
    "Anaya Qureshi",
    "Veer Kulkarni",
    "Saanvi Banerjee",
    "Aarav Ghosh",
    "Kiara Pillai",
    "Ishita Reddy",
    "Neil Dutta",
    "Mahika Sen",
    "Rehan Ali",
    "Trisha Paul",
    "Aryan Bhatt",
    "Jiya Kaur",
    "Kabir Nambiar",
    "Rhea Shetty",
]

# Fixed people so the demo, interventions, and tests can find the same students.
PINNED = {
    ("CS-A", "scripted_recovery"): "Rahul Sharma",
    ("CS-A", "test_decline"): "Ananya Joshi",
    ("CS-B", "missing_assignments"): "Kabir Malhotra",
    ("EC-A", "multiple"): "Imran Qureshi",
    ("ME-A", "attendance_decline"): "Sneha Patil",
}


def week_start(week: int) -> date:
    return TERM_START + timedelta(days=(week - 1) * 7)


def _clip(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _row(attendance: float, submitted: int, test_score: float, week: int) -> dict:
    lessons = int(round(_clip(attendance, 0, 100) / 100 * CLASSES_HELD_PER_WEEK))
    return {
        "week": week,
        "lessons": lessons,
        "attendance": round(lessons / CLASSES_HELD_PER_WEEK * 100, 1),
        "assigned": ASSIGNMENTS_PER_WEEK,
        "submitted": int(max(0, min(ASSIGNMENTS_PER_WEEK, submitted))),
        "test_score": round(_clip(test_score, 0, 100), 1),
    }


def scripted_recovery_weeks() -> list[dict]:
    """Rahul's semester. Scored by the normal rules, this is low through week 4,
    medium in week 5, high in week 6, and low again by week 12 after support."""

    raw = [
        (96, 2, 88),
        (90, 2, 84),
        (84, 1, 80),
        (74, 1, 68),
        (62, 0, 55),
        (48, 0, 36),
        (42, 0, 34),
        (38, 0, 32),
        (70, 2, 58),
        (82, 2, 66),
        (88, 2, 72),
        (91, 2, 76),
        (93, 2, 80),
        (94, 2, 82),
    ]
    return [_row(att, sub, test, index + 1) for index, (att, sub, test) in enumerate(raw)]


def _series_for(pattern: str, rng: np.random.Generator) -> list[dict]:
    if pattern == "scripted_recovery":
        return scripted_recovery_weeks()
    if pattern == "high":
        attendance_base = float(rng.uniform(93, 98))
        test_base = float(rng.uniform(82, 93))
        return [
            _row(max(89, rng.normal(attendance_base, 1.0)), 2, max(78, rng.normal(test_base, 1.8)), week)
            for week in range(1, TOTAL_WEEKS + 1)
        ]
    if pattern == "attendance_decline":
        start = float(rng.uniform(94, 98))
        end = float(rng.uniform(44, 54))
        test_base = float(rng.uniform(78, 88))
        rows = []
        for week in range(1, TOTAL_WEEKS + 1):
            progress = (week - 1) / (TOTAL_WEEKS - 1)
            attendance = start + (end - start) * progress + float(rng.normal(0, 0.6))
            rows.append(_row(attendance, 2, max(76, rng.normal(test_base, 1.5)), week))
        return rows
    if pattern == "missing_assignments":
        # Assignment points alone top out at 25, which is still low risk.
        # A mild second factor lets the missed work show up as medium risk
        # while remaining the largest part of the score.
        attendance_base = float(rng.uniform(78, 83))
        test_base = float(rng.uniform(76, 86))
        rows = []
        for week in range(1, TOTAL_WEEKS + 1):
            if week <= 3:
                submitted = 2
            elif week <= 5:
                submitted = 1
            else:
                submitted = 0 if rng.random() < 0.8 else 1
            rows.append(
                _row(rng.normal(attendance_base, 1.2), submitted, rng.normal(test_base, 2.0), week)
            )
        return rows
    if pattern == "test_decline":
        start = float(rng.uniform(84, 90))
        end = float(rng.uniform(36, 48))
        attendance_base = float(rng.uniform(90, 97))
        rows = []
        for week in range(1, TOTAL_WEEKS + 1):
            if week <= 3:
                test_score = start + float(rng.normal(0, 1.2))
            else:
                progress = (week - 3) / 11
                test_score = start + (end - start) * progress + float(rng.normal(0, 1.4))
            rows.append(_row(rng.normal(attendance_base, 1.0), 2, test_score, week))
        return rows
    if pattern == "multiple":
        rows = []
        for week in range(1, TOTAL_WEEKS + 1):
            if week == 1:
                attendance, submitted, test_score = float(rng.uniform(90, 96)), 2, float(rng.uniform(78, 86))
            elif week == 2:
                attendance, submitted, test_score = float(rng.uniform(76, 84)), 2, float(rng.uniform(74, 82))
            elif week == 3:
                attendance, submitted, test_score = float(rng.uniform(66, 74)), 1, float(rng.uniform(66, 76))
            elif week == 4:
                attendance, submitted, test_score = float(rng.uniform(58, 66)), 0, float(rng.uniform(54, 64))
            else:
                attendance = 56 - (week - 4) * float(rng.uniform(2.2, 3.4))
                submitted = 0
                test_score = 58 - (week - 4) * float(rng.uniform(2.0, 3.2))
            rows.append(_row(attendance, submitted, test_score, week))
        return rows
    if pattern == "recovery":
        base = scripted_recovery_weeks()
        rows = []
        for item in base:
            rows.append(
                _row(
                    item["attendance"] + float(rng.normal(0, 1.8)),
                    item["submitted"],
                    item["test_score"] + float(rng.normal(0, 2.2)),
                    item["week"],
                )
            )
        return rows
    phase = float(rng.uniform(0, 2.5))
    rows = []
    for week in range(1, TOTAL_WEEKS + 1):
        attendance = 78 + 12 * math.sin(week / 1.8 + phase)
        test_score = 72 + 10 * math.sin(week / 2.2 + phase)
        submitted = 2 if math.sin(week / 1.4 + phase) > -0.15 else 0
        rows.append(_row(attendance, submitted, test_score, week))
    return rows


def _email(full_name: str) -> str:
    local = (
        full_name.lower()
        .replace("'", "")
        .replace(".", "")
        .replace(" ", ".")
    )
    return f"{local}@school.edu"


def generate_cohort(seed: int = 42) -> dict:
    rng = np.random.default_rng(seed)
    for code, patterns in CLASS_PATTERNS.items():
        if len(patterns) != 18:
            raise RuntimeError(f"{code} must have 18 students, found {len(patterns)}.")

    used_names = set(PINNED.values())
    pool = [name for name in NAME_POOL if name not in used_names]
    if len(pool) < 72 - len(used_names):
        raise RuntimeError("Not enough names for the synthetic cohort.")

    students: list[dict] = []
    pinned_used: set[tuple[str, str]] = set()
    for class_def in CLASS_DEFS:
        code = class_def["code"]
        counter = 1
        for pattern in CLASS_PATTERNS[code]:
            pin_key = (code, pattern)
            if pin_key in PINNED and pin_key not in pinned_used:
                full_name = PINNED[pin_key]
                pinned_used.add(pin_key)
            else:
                full_name = pool.pop(0)
            students.append(
                {
                    "student_code": f"{code}-{counter:03d}",
                    "full_name": full_name,
                    "email": _email(full_name),
                    "class_code": code,
                    "enrollment_date": TERM_START - timedelta(days=int(counter % 5)),
                    "pattern": pattern,
                    "weeks": _series_for(pattern, rng),
                }
            )
            counter += 1

    return {
        "term": {
            "name": TERM_NAME,
            "start_date": TERM_START,
            "end_date": TERM_END,
            "total_weeks": TOTAL_WEEKS,
        },
        "classes": CLASS_DEFS,
        "students": students,
    }
