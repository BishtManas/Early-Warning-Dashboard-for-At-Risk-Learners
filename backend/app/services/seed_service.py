"""Create the demo school, 72 learners, and the worked examples.

Called on an empty database and from the administrator reset action.
"""

from __future__ import annotations

import secrets
from datetime import date, datetime, timedelta

import numpy as np
from sqlalchemy import insert
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.database.base import Base
from app.database.session import engine
from app.models import (
    AcademicTerm,
    AppSetting,
    Assignment,
    AssignmentSubmission,
    AttendanceMark,
    AttendanceSession,
    Intervention,
    InterventionFollowup,
    Message,
    Note,
    OnlineClass,
    SchoolClass,
    Student,
    TestScore,
    User,
    WeeklyAttendance,
)
from app.models.entities import utcnow
from app.services.academics import ensure_class_assignments, ensure_class_sessions, recompute_all, week_start_for
from app.services.audit import write_audit
from app.services.data_generator import generate_cohort
from app.services.model_service import train_demo_model
from app.services.notifications import rebuild_notifications
from app.services.risk_engine import DEFAULT_SETTINGS
from app.utils.constants import ASSIGNMENT_TITLES, CLASSES_HELD_PER_WEEK, TEST_NAME

DEMO_USERS = [
    {
        "key": "admin",
        "email": "admin@ewd.edu",
        "password": "Admin@123",
        "full_name": "Ananya Krishnan",
        "role": "admin",
    },
    {
        "key": "teacher",
        "email": "teacher@ewd.edu",
        "password": "Teacher@123",
        "full_name": "Rohan Mehta",
        "role": "teacher",
    },
    {
        "key": "teacher2",
        "email": "meera@ewd.edu",
        "password": "Teacher@123",
        "full_name": "Dr. Meera Iyer",
        "role": "teacher",
    },
]

DEMO_STUDENT_USERS = [
    {"key": "rahul", "email": "rahul@student.ewd.edu", "password": "Student@123", "student_name": "Rahul Sharma"},
    {"key": "ananya", "email": "ananya@student.ewd.edu", "password": "Student@123", "student_name": "Ananya Joshi"},
]


def clear_database(db: Session) -> None:
    for table in reversed(Base.metadata.sorted_tables):
        db.execute(table.delete())
    db.commit()


def seed_database(db: Session) -> dict:
    cohort = generate_cohort()
    rng = np.random.default_rng(7)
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
        users[item["key"]] = user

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
        ensure_class_sessions(db, school_class.id, term)

    assignments = {
        (row.class_id, row.week_number, row.title): row
        for row in db.query(Assignment).filter(Assignment.term_id == term.id)
    }
    sessions: dict[tuple[int, int], list[int]] = {}
    for row in (
        db.query(AttendanceSession)
        .filter(AttendanceSession.term_id == term.id)
        .order_by(AttendanceSession.session_number)
    ):
        sessions.setdefault((row.class_id, row.week_number), []).append(row.id)
    marks: list[dict] = []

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
            attended = int(week["lessons"])
            session_ids = sessions[(class_id, week["week"])]
            missed = set(rng.choice(len(session_ids), size=len(session_ids) - attended, replace=False).tolist())
            for index, session_id in enumerate(session_ids):
                status = "absent" if index in missed else ("late" if rng.random() < 0.04 else "present")
                marks.append({"session_id": session_id, "student_id": student.id, "status": status})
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
    now = utcnow()
    for start in range(0, len(marks), 2000):
        chunk = [{**row, "created_at": now, "updated_at": now} for row in marks[start : start + 2000]]
        db.execute(insert(AttendanceMark), chunk)
    db.flush()
    recompute_all(db)
    _seed_interventions(db, users["teacher"])
    _seed_student_accounts(db, users)
    _seed_notes(db, users, class_map)
    _seed_online_classes(db, users, class_map)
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


def _seed_student_accounts(db: Session, users: dict[str, User]) -> None:
    for item in DEMO_STUDENT_USERS:
        student = db.query(Student).filter(Student.full_name == item["student_name"]).one()
        user = User(
            email=item["email"],
            password_hash=hash_password(item["password"]),
            full_name=student.full_name,
            role="student",
            student_id=student.id,
        )
        db.add(user)
        db.flush()
        users[item["key"]] = user

    now = utcnow()
    conversations = [
        (
            users["teacher"],
            users["rahul"],
            [
                ("staff", "Hi Rahul, welcome back after the extra classes. How are you finding the new timetable?", 50),
                ("student", "Hi sir, much better now. The Tuesday session really helps with the problem sets.", 46),
                ("staff", "Great to hear. Remember the lab report is due Friday. Message me if you get stuck.", 45),
            ],
        ),
        (
            users["teacher2"],
            users["ananya"],
            [
                ("staff", "Hi Ananya, shall we go through the last two weekly checks together on Monday?", 30),
                ("student", "Yes please, ma'am. Topic 4 and 5 were the hardest for me.", 28),
            ],
        ),
    ]
    for staff, student, lines in conversations:
        for who, body, hours_ago in lines:
            sender, recipient = (staff, student) if who == "staff" else (student, staff)
            sent = now - timedelta(hours=hours_ago)
            db.add(
                Message(
                    sender_id=sender.id,
                    recipient_id=recipient.id,
                    body=body,
                    created_at=sent,
                    read_at=sent + timedelta(minutes=20),
                )
            )
    db.flush()


DEMO_NOTES = [
    {
        "author": "teacher",
        "class": None,
        "subject": "General",
        "pinned": True,
        "days_ago": 1,
        "title": "End-semester exam timetable and how to prepare",
        "body": (
            "The end-semester exams start on Monday 14 December. The full timetable is on the notice board and in the college portal.\n\n"
            "How to prepare in the next ten days:\n"
            "- Make a list of every topic, then mark each one green, amber, or red for how confident you feel.\n"
            "- Spend most of your time on the amber topics. They improve fastest.\n"
            "- Do at least two past papers under timed conditions.\n"
            "- Sleep properly the night before. A tired brain forgets what it knows.\n\n"
            "If you are worried about any paper, message me. That is what I am here for."
        ),
    },
    {
        "author": "teacher",
        "class": "CS-A",
        "subject": "Data Structures",
        "pinned": True,
        "days_ago": 2,
        "title": "Unit 4 summary: Trees and Binary Search Trees",
        "body": (
            "A tree is a set of nodes joined by edges with no cycles. The top node is the root, and nodes with no children are leaves.\n\n"
            "Binary Search Tree (BST) rule: for every node, everything in the left subtree is smaller and everything in the right subtree is larger.\n\n"
            "Key operations and their average time:\n"
            "- Search: O(log n)\n"
            "- Insert: O(log n)\n"
            "- Delete: O(log n). Three cases: leaf, one child, two children (replace with the in-order successor).\n\n"
            "Worst case is O(n) when the tree becomes a straight line, for example after inserting sorted data. Balanced trees such as AVL fix this.\n\n"
            "Traversals to memorise: in-order (left, root, right) gives sorted output; pre-order (root, left, right); post-order (left, right, root)."
        ),
    },
    {
        "author": "teacher",
        "class": "CS-A",
        "subject": "Data Structures",
        "pinned": False,
        "days_ago": 6,
        "title": "Practice set: linked lists (answers on Friday)",
        "body": (
            "Try these before Friday's class. Write the code by hand first, then test it.\n\n"
            "1. Reverse a singly linked list in place.\n"
            "2. Find the middle node in one pass (hint: slow and fast pointers).\n"
            "3. Detect whether a list has a cycle.\n"
            "4. Merge two sorted lists into one sorted list.\n"
            "5. Remove the n-th node from the end.\n\n"
            "Do not worry if question 5 takes a while. We will go through it together."
        ),
    },
    {
        "author": "teacher2",
        "class": "CS-A",
        "subject": "Discrete Mathematics",
        "pinned": False,
        "days_ago": 3,
        "title": "Proof by induction: a step-by-step template",
        "body": (
            "Every induction proof has the same three parts.\n\n"
            "1. Base case: show the statement is true for the first value, usually n = 1.\n"
            "2. Inductive hypothesis: assume it is true for some n = k.\n"
            "3. Inductive step: using that assumption, show it is true for n = k + 1.\n\n"
            "Worked example: prove 1 + 2 + ... + n = n(n + 1) / 2.\n"
            "Base case: n = 1 gives 1 = 1(2)/2 = 1. True.\n"
            "Step: assume 1 + ... + k = k(k + 1)/2. Add (k + 1) to both sides: k(k + 1)/2 + (k + 1) = (k + 1)(k + 2)/2. That is the formula for k + 1, so it holds for all n.\n\n"
            "Common mistake: forgetting to actually use the hypothesis in step 3."
        ),
    },
    {
        "author": "teacher2",
        "class": "CS-A",
        "subject": "Discrete Mathematics",
        "pinned": False,
        "days_ago": 9,
        "title": "Sets and relations cheat sheet",
        "body": (
            "Union A ∪ B: in A or B. Intersection A ∩ B: in both. Difference A − B: in A but not B.\n\n"
            "A relation R on a set is:\n"
            "- Reflexive if every element relates to itself.\n"
            "- Symmetric if a R b means b R a.\n"
            "- Transitive if a R b and b R c mean a R c.\n\n"
            "Reflexive + symmetric + transitive = an equivalence relation. Reflexive + antisymmetric + transitive = a partial order."
        ),
    },
    {
        "author": "teacher",
        "class": "CS-A",
        "subject": "Programming Lab",
        "pinned": False,
        "days_ago": 4,
        "title": "Lab report format (due Friday)",
        "body": (
            "Please use this structure for the lab report:\n\n"
            "1. Aim: one sentence.\n"
            "2. Algorithm: numbered steps in plain English.\n"
            "3. Code: neatly indented, with comments only where the logic is not obvious.\n"
            "4. Sample input and output: at least three test cases, including one edge case.\n"
            "5. Result: what worked, and anything that did not.\n\n"
            "Submit as a single PDF. Late submissions are fine if you tell me in advance."
        ),
    },
    {
        "author": "teacher2",
        "class": "CS-B",
        "subject": "Operating Systems",
        "pinned": False,
        "days_ago": 5,
        "title": "CPU scheduling algorithms compared",
        "body": (
            "FCFS: simple, but short jobs can wait behind long ones.\n"
            "SJF: lowest average waiting time, but needs to know job lengths.\n"
            "Round Robin: fair, and the time quantum decides the trade-off between response time and overhead.\n"
            "Priority: can starve low-priority jobs. Ageing fixes that."
        ),
    },
    {
        "author": "teacher",
        "class": "EC-A",
        "subject": "Digital Electronics",
        "pinned": False,
        "days_ago": 7,
        "title": "Karnaugh maps in five minutes",
        "body": (
            "Group the 1s in rectangles of 1, 2, 4, or 8 cells. Make every group as large as possible, and wrap around the edges if it helps. "
            "Each group becomes one product term. Fewer, larger groups give a simpler expression."
        ),
    },
    {
        "author": "teacher",
        "class": "CS-A",
        "subject": "Data Structures",
        "pinned": False,
        "days_ago": 2,
        "pdf": "Unit-4-trees-handout.pdf",
        "title": "Unit 4 class handout (PDF)",
        "body": (
            "The class notes for trees are attached as a PDF, so you can print them or read them on your phone. "
            "Bring any questions to Friday's class."
        ),
    },
]


def _simple_pdf(lines: list[str]) -> bytes:
    """A one-page PDF with plain text. Used only for the demo handout."""
    commands = ["BT", "/F1 12 Tf", "72 740 Td", "18 TL"]
    for index, line in enumerate(lines):
        text = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        commands.append(f"({text}) Tj" if index == 0 else f"T* ({text}) Tj")
    commands.append("ET")
    stream = "\n".join(commands).encode("latin-1")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n".encode() + obj + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n".encode()
    out += b"0000000000 65535 f \n"
    for offset in offsets:
        out += f"{offset:010d} 00000 n \n".encode()
    out += f"trailer << /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return bytes(out)


def _seed_notes(db: Session, users: dict[str, User], class_map: dict[str, SchoolClass]) -> None:
    from app.services.notes import save_pdf_bytes

    now = utcnow()
    for item in DEMO_NOTES:
        stamp = now - timedelta(days=item["days_ago"], hours=2)
        file_name = stored_name = None
        file_size = None
        if item.get("pdf"):
            file_name, stored_name, file_size = save_pdf_bytes(
                _simple_pdf(
                    [
                        "Unit 4 class handout",
                        "Data Structures  |  Computer Science, Section A",
                        "",
                        "A tree is a set of nodes joined by edges with no cycles.",
                        "The top node is the root. Nodes with no children are leaves.",
                        "",
                        "Binary search tree: left subtree is smaller, right is larger.",
                        "Search, insert, and delete take O(log n) on a balanced tree.",
                        "",
                        "Traversals to memorise:",
                        "  in-order: left, root, right",
                        "  pre-order: root, left, right",
                        "  post-order: left, right, root",
                    ]
                ),
                item["pdf"],
            )
        db.add(
            Note(
                author_id=users[item["author"]].id,
                class_id=class_map[item["class"]].id if item["class"] else None,
                title=item["title"],
                subject=item["subject"],
                body=item["body"],
                pinned=item["pinned"],
                file_name=file_name,
                stored_name=stored_name,
                file_size=file_size,
                created_at=stamp,
                updated_at=stamp,
            )
        )
    db.flush()


def _seed_online_classes(db: Session, users: dict[str, User], class_map: dict[str, SchoolClass]) -> None:
    now = utcnow()
    sessions = [
        {
            "host": "teacher",
            "class": "CS-A",
            "title": "Trees revision class",
            "subject": "Data Structures",
            "description": "Bring your notes. We will walk through binary search trees, then the three traversals. Ask questions in the chat.",
            "starts_at": now - timedelta(minutes=8),
            "duration_minutes": 50,
            "status": "live",
            "started_at": now - timedelta(minutes=8),
            "ended_at": None,
        },
        {
            "host": "teacher2",
            "class": "CS-A",
            "title": "Induction doubt session",
            "subject": "Discrete Mathematics",
            "description": "Bring one proof you are stuck on. We will use the three-part template from the notes.",
            "starts_at": now + timedelta(days=1, hours=2),
            "duration_minutes": 40,
            "status": "scheduled",
            "started_at": None,
            "ended_at": None,
        },
        {
            "host": "teacher",
            "class": "CS-A",
            "title": "Linked lists practice",
            "subject": "Data Structures",
            "description": "We solved the reverse-a-list question and the slow and fast pointer trick.",
            "starts_at": now - timedelta(days=1, hours=3),
            "duration_minutes": 45,
            "status": "ended",
            "started_at": now - timedelta(days=1, hours=3),
            "ended_at": now - timedelta(days=1, hours=2),
        },
    ]
    for item in sessions:
        db.add(
            OnlineClass(
                host_id=users[item["host"]].id,
                class_id=class_map[item["class"]].id,
                title=item["title"],
                subject=item["subject"],
                description=item["description"],
                starts_at=item["starts_at"],
                duration_minutes=item["duration_minutes"],
                status=item["status"],
                room_name=secrets.token_hex(16),
                started_at=item["started_at"],
                ended_at=item["ended_at"],
            )
        )
    db.flush()


def reset_and_seed(db: Session) -> dict:
    clear_database(db)
    Base.metadata.create_all(bind=engine)
    return seed_database(db)
