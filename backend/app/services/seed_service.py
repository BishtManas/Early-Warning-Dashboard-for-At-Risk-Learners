"""Create the demo school, 72 learners, and the worked examples.

Called on an empty database and from the administrator reset action.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.database.base import Base
from app.database.session import engine
from app.models import (
    AcademicTerm,
    AppSetting,
    Assignment,
    AssignmentSubmission,
    Intervention,
    InterventionFollowup,
    SchoolClass,
    Student,
    TestScore,
    User,
    WeeklyAttendance,
)
from app.services.academics import ensure_class_assignments, recompute_all, week_start_for
from app.services.audit import write_audit
from app.services.data_generator import generate_cohort
from app.services.model_service import train_demo_model
from app.services.notifications import rebuild_notifications
from app.services.risk_engine import DEFAULT_SETTINGS
from app.utils.constants import ASSIGNMENT_TITLES, CLASSES_HELD_PER_WEEK, TEST_NAME

DEMO_USERS = [
    {
        "email": "admin@ewd.edu",
        "password": "Admin@123",
        "full_name": "Ananya Krishnan",
        "role": "admin",
    },
    {
        "email": "teacher@ewd.edu",
        "password": "Teacher@123",
        "full_name": "Rohan Mehta",
        "role": "teacher",
    },
]


def clear_database(db: Session) -> None:
    for table in reversed(Base.metadata.sorted_tables):
        db.execute(table.delete())
    db.commit()


def seed_database(db: Session) -> dict:
    cohort = generate_cohort()
    users = {}
    for item in DEMO_USERS:
        user = User(
            email=item["email"],
            password_hash=hash_password(item["password"]),
            full_name=item["full_name"],
            role=item["role"],
        )
        db.add(user)
        db.flush()
        users[item["role"]] = user

    db.add(AppSetting(key="risk", value=DEFAULT_SETTINGS))
    class_map: dict[str, SchoolClass] = {}
    for item in cohort["classes"]:
        school_class = SchoolClass(code=item["code"], name=item["name"], department=item["department"])
        db.add(school_class)
        db.flush()
        class_map[item["code"]] = school_class

    term_info = cohort["term"]
    term = AcademicTerm(
        name=term_info["name"],
        start_date=term_info["start_date"],
        end_date=term_info["end_date"],
        total_weeks=term_info["total_weeks"],
        is_current=True,
    )
    db.add(term)
    db.flush()

    for school_class in class_map.values():
        ensure_class_assignments(db, school_class.id, term)

    assignments = {
        (row.class_id, row.week_number, row.title): row
        for row in db.query(Assignment).filter(Assignment.term_id == term.id)
    }

    for record in cohort["students"]:
        student = Student(
            student_code=record["student_code"],
            full_name=record["full_name"],
            email=record["email"],
            class_id=class_map[record["class_code"]].id,
            enrollment_date=record["enrollment_date"],
            pattern=record["pattern"],
        )
        db.add(student)
        db.flush()
        class_id = student.class_id
        for week in record["weeks"]:
            attended = int(round(week["attendance"] / 100 * CLASSES_HELD_PER_WEEK))
            db.add(
                WeeklyAttendance(
                    student_id=student.id,
                    term_id=term.id,
                    week_number=week["week"],
                    attendance_percent=week["attendance"],
                    classes_held=CLASSES_HELD_PER_WEEK,
                    classes_attended=attended,
                )
            )
            db.add(
                TestScore(
                    student_id=student.id,
                    term_id=term.id,
                    week_number=week["week"],
                    test_name=TEST_NAME,
                    score=week["test_score"],
                    max_score=100,
                )
            )
            due = week_start_for(term, week["week"]) + timedelta(days=6)
            for index, title in enumerate(ASSIGNMENT_TITLES):
                assignment = assignments[(class_id, week["week"], title)]
                submitted = index < int(week["submitted"])
                db.add(
                    AssignmentSubmission(
                        assignment_id=assignment.id,
                        student_id=student.id,
                        submitted=submitted,
                        score=week["test_score"] if submitted else None,
                        submitted_at=datetime.combine(due, datetime.min.time()) if submitted else None,
                    )
                )
    db.flush()
    recompute_all(db)
    _seed_interventions(db, users["teacher"])
    rebuild_notifications(db)
    train_demo_model(db)
    write_audit(
        db,
        users["admin"].id,
        "seed_demo",
        "database",
        None,
        f"Generated {len(cohort['students'])} synthetic students across {term.total_weeks} weeks.",
    )
    db.commit()
    return {"students": len(cohort["students"]), "weeks": term.total_weeks}


def _seed_interventions(db: Session, teacher: User) -> None:
    def student_named(name: str) -> Student:
        student = db.query(Student).filter(Student.full_name == name).one()
        return student

    def recovery_partner() -> Student:
        return (
            db.query(Student)
            .filter(Student.pattern == "recovery", Student.full_name != "Rahul Sharma")
            .order_by(Student.student_code)
            .first()
        )

    stories = [
        {
            "student": student_named("Rahul Sharma"),
            "type": "extra_classes",
            "day": date(2026, 9, 21),
            "description": (
                "Rahul's attendance, assignments, and test scores had all slipped. "
                "Agreed two extra classes a week and a short list of missing work."
            ),
            "mentor": "Dr. Meera Iyer",
            "expected": "Attendance back above 85% and recent tests above 70 within four weeks.",
            "follow_up": date(2026, 10, 19),
            "status": "completed",
            "note": "Later weeks show higher attendance and test scores than week 8. Recorded as an observation.",
        },
        {
            "student": recovery_partner(),
            "type": "study_plan",
            "day": date(2026, 9, 21),
            "description": "Built a weekly study plan after several weeks of missed work and lower tests.",
            "mentor": "Dr. Meera Iyer",
            "expected": "Submit both weekly assignments and lift the recent test average above 70.",
            "follow_up": date(2026, 10, 19),
            "status": "completed",
            "note": "Indicators later in the semester are stronger than they were at the start of the plan.",
        },
        {
            "student": student_named("Imran Qureshi"),
            "type": "mentor_conversation",
            "day": date(2026, 9, 7),
            "description": "Talked through attendance and missing work. Imran asked for more time on problem sets.",
            "mentor": "Arjun Deshpande",
            "expected": "Attendance above 75% and at least one assignment submitted each week.",
            "follow_up": date(2026, 10, 5),
            "status": "completed",
            "note": "The later scores did not improve. The record stays so the comparison is honest.",
        },
        {
            "student": student_named("Sneha Patil"),
            "type": "guardian_meeting",
            "day": date(2026, 12, 1),
            "description": "Attendance has been falling for most of the semester. Meeting arranged with a guardian.",
            "mentor": teacher.full_name,
            "expected": "Agree a morning check-in so attendance stops falling before finals.",
            "follow_up": date(2026, 12, 5),
            "status": "in_progress",
            "note": None,
        },
        {
            "student": student_named("Kabir Malhotra"),
            "type": "assignment_support",
            "day": date(2026, 12, 2),
            "description": "Kabir is attending but a large share of assignments is missing. Support session booked.",
            "mentor": teacher.full_name,
            "expected": "Submit the backlog in two smaller batches.",
            "follow_up": date(2026, 12, 10),
            "status": "planned",
            "note": None,
        },
        {
            "student": student_named("Ananya Joshi"),
            "type": "academic_counseling",
            "day": date(2026, 11, 2),
            "description": "Test scores have been sliding while attendance stayed steady. Counseling booked before finals.",
            "mentor": "Dr. Meera Iyer",
            "expected": "A revision plan for the topics missed in the last four tests.",
            "follow_up": date(2026, 12, 8),
            "status": "in_progress",
            "note": None,
        },
    ]
    from app.services.academics import apply_before_snapshot, get_current_term

    term = get_current_term(db)
    for story in stories:
        student = story["student"]
        if student is None:
            continue
        intervention = Intervention(
            student_id=student.id,
            teacher_id=teacher.id,
            intervention_type=story["type"],
            intervention_date=story["day"],
            description=story["description"],
            mentor_name=story["mentor"],
            expected_improvement=story["expected"],
            follow_up_date=story["follow_up"],
            status=story["status"],
        )
        db.add(intervention)
        db.flush()
        apply_before_snapshot(db, intervention, term)
        if story["note"] and story["status"] == "completed":
            db.add(
                InterventionFollowup(
                    intervention_id=intervention.id,
                    followup_date=story["follow_up"],
                    notes=story["note"],
                    outcome="Recorded by staff",
                )
            )
    db.flush()


def reset_and_seed(db: Session) -> dict:
    clear_database(db)
    Base.metadata.create_all(bind=engine)
    return seed_database(db)
