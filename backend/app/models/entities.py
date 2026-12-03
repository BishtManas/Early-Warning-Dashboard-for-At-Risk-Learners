"""Relational schema for the early-warning dashboard.

Weekly facts are unique per student and week so the same week cannot be
stored twice. Risk rows are calculated from those facts and can be rebuilt.
"""

from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(120))
    role: Mapped[str] = mapped_column(String(20), index=True)

    interventions: Mapped[list["Intervention"]] = relationship(back_populates="teacher")
    notifications: Mapped[list["Notification"]] = relationship(back_populates="user")
    audit_logs: Mapped[list["AuditLog"]] = relationship(back_populates="user")


class SchoolClass(Base, TimestampMixin):
    __tablename__ = "classes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    department: Mapped[str] = mapped_column(String(80))

    students: Mapped[list["Student"]] = relationship(back_populates="class_group")
    assignments: Mapped[list["Assignment"]] = relationship(back_populates="class_group")


class AcademicTerm(Base, TimestampMixin):
    __tablename__ = "academic_terms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    start_date: Mapped[datetime] = mapped_column(Date)
    end_date: Mapped[datetime] = mapped_column(Date)
    total_weeks: Mapped[int] = mapped_column(Integer)
    is_current: Mapped[bool] = mapped_column(Boolean, default=False, index=True)


class Student(Base, TimestampMixin):
    __tablename__ = "students"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    student_code: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120), index=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    class_id: Mapped[int] = mapped_column(ForeignKey("classes.id"), index=True)
    enrollment_date: Mapped[datetime] = mapped_column(Date)
    pattern: Mapped[str | None] = mapped_column(String(40), nullable=True)

    class_group: Mapped[SchoolClass] = relationship(back_populates="students")
    attendance_rows: Mapped[list["WeeklyAttendance"]] = relationship(
        back_populates="student", cascade="all, delete-orphan"
    )
    submissions: Mapped[list["AssignmentSubmission"]] = relationship(
        back_populates="student", cascade="all, delete-orphan"
    )
    test_scores: Mapped[list["TestScore"]] = relationship(
        back_populates="student", cascade="all, delete-orphan"
    )
    risk_scores: Mapped[list["WeeklyRiskScore"]] = relationship(
        back_populates="student", cascade="all, delete-orphan"
    )
    interventions: Mapped[list["Intervention"]] = relationship(
        back_populates="student", cascade="all, delete-orphan"
    )
    notifications: Mapped[list["Notification"]] = relationship(back_populates="student")


class WeeklyAttendance(Base, TimestampMixin):
    __tablename__ = "weekly_attendance"
    __table_args__ = (UniqueConstraint("student_id", "term_id", "week_number", name="uq_attendance_week"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    term_id: Mapped[int] = mapped_column(ForeignKey("academic_terms.id"), index=True)
    week_number: Mapped[int] = mapped_column(Integer, index=True)
    attendance_percent: Mapped[float] = mapped_column(Float)
    classes_held: Mapped[int] = mapped_column(Integer, default=10)
    classes_attended: Mapped[int] = mapped_column(Integer, default=0)

    student: Mapped[Student] = relationship(back_populates="attendance_rows")


class Assignment(Base, TimestampMixin):
    __tablename__ = "assignments"
    __table_args__ = (
        UniqueConstraint("class_id", "term_id", "week_number", "title", name="uq_assignment_week_title"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    class_id: Mapped[int] = mapped_column(ForeignKey("classes.id"), index=True)
    term_id: Mapped[int] = mapped_column(ForeignKey("academic_terms.id"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    week_number: Mapped[int] = mapped_column(Integer, index=True)
    due_date: Mapped[datetime] = mapped_column(Date)
    max_score: Mapped[float] = mapped_column(Float, default=100)

    class_group: Mapped[SchoolClass] = relationship(back_populates="assignments")
    submissions: Mapped[list["AssignmentSubmission"]] = relationship(
        back_populates="assignment", cascade="all, delete-orphan"
    )


class AssignmentSubmission(Base, TimestampMixin):
    __tablename__ = "assignment_submissions"
    __table_args__ = (UniqueConstraint("assignment_id", "student_id", name="uq_submission_student"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    assignment_id: Mapped[int] = mapped_column(ForeignKey("assignments.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    submitted: Mapped[bool] = mapped_column(Boolean, default=False)
    score: Mapped[float | None] = mapped_column(Float, nullable=True)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    assignment: Mapped[Assignment] = relationship(back_populates="submissions")
    student: Mapped[Student] = relationship(back_populates="submissions")


class TestScore(Base, TimestampMixin):
    __tablename__ = "test_scores"
    __table_args__ = (UniqueConstraint("student_id", "term_id", "week_number", "test_name", name="uq_test_week"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    term_id: Mapped[int] = mapped_column(ForeignKey("academic_terms.id"), index=True)
    week_number: Mapped[int] = mapped_column(Integer, index=True)
    test_name: Mapped[str] = mapped_column(String(120), default="Weekly check")
    score: Mapped[float] = mapped_column(Float)
    max_score: Mapped[float] = mapped_column(Float, default=100)

    student: Mapped[Student] = relationship(back_populates="test_scores")


class WeeklyRiskScore(Base, TimestampMixin):
    __tablename__ = "weekly_risk_scores"
    __table_args__ = (UniqueConstraint("student_id", "term_id", "week_number", name="uq_risk_week"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    term_id: Mapped[int] = mapped_column(ForeignKey("academic_terms.id"), index=True)
    week_number: Mapped[int] = mapped_column(Integer, index=True)
    attendance_percent: Mapped[float] = mapped_column(Float)
    missed_assignment_percent: Mapped[float] = mapped_column(Float)
    assignment_completion: Mapped[float] = mapped_column(Float)
    test_average: Mapped[float] = mapped_column(Float)
    attendance_points: Mapped[int] = mapped_column(Integer)
    assignment_points: Mapped[int] = mapped_column(Integer)
    test_points: Mapped[int] = mapped_column(Integer)
    total_score: Mapped[int] = mapped_column(Integer, index=True)
    category: Mapped[str] = mapped_column(String(16), index=True)
    trend: Mapped[str] = mapped_column(String(16), index=True)
    score_change: Mapped[int | None] = mapped_column(Integer, nullable=True)
    explanation: Mapped[dict] = mapped_column(JSON)

    student: Mapped[Student] = relationship(back_populates="risk_scores")
    factors: Mapped[list["RiskFactor"]] = relationship(
        back_populates="weekly_score", cascade="all, delete-orphan"
    )


class RiskFactor(Base, TimestampMixin):
    __tablename__ = "risk_factors"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    weekly_risk_score_id: Mapped[int] = mapped_column(
        ForeignKey("weekly_risk_scores.id", ondelete="CASCADE"), index=True
    )
    factor_type: Mapped[str] = mapped_column(String(32))
    points: Mapped[int] = mapped_column(Integer)
    metric_value: Mapped[float] = mapped_column(Float)
    explanation: Mapped[str] = mapped_column(Text)

    weekly_score: Mapped[WeeklyRiskScore] = relationship(back_populates="factors")


class Intervention(Base, TimestampMixin):
    __tablename__ = "interventions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    teacher_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    intervention_type: Mapped[str] = mapped_column(String(40), index=True)
    intervention_date: Mapped[datetime] = mapped_column(Date, index=True)
    description: Mapped[str] = mapped_column(Text)
    mentor_name: Mapped[str] = mapped_column(String(120))
    expected_improvement: Mapped[str] = mapped_column(Text)
    follow_up_date: Mapped[datetime | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(20), index=True, default="planned")
    before_week: Mapped[int | None] = mapped_column(Integer, nullable=True)
    before_attendance: Mapped[float | None] = mapped_column(Float, nullable=True)
    before_assignment_completion: Mapped[float | None] = mapped_column(Float, nullable=True)
    before_test_average: Mapped[float | None] = mapped_column(Float, nullable=True)
    before_risk_score: Mapped[int | None] = mapped_column(Integer, nullable=True)

    student: Mapped[Student] = relationship(back_populates="interventions")
    teacher: Mapped[User | None] = relationship(back_populates="interventions")
    followups: Mapped[list["InterventionFollowup"]] = relationship(
        back_populates="intervention", cascade="all, delete-orphan"
    )


class InterventionFollowup(Base, TimestampMixin):
    __tablename__ = "intervention_followups"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    intervention_id: Mapped[int] = mapped_column(
        ForeignKey("interventions.id", ondelete="CASCADE"), index=True
    )
    followup_date: Mapped[datetime] = mapped_column(Date)
    notes: Mapped[str] = mapped_column(Text)
    outcome: Mapped[str | None] = mapped_column(String(80), nullable=True)
    after_week: Mapped[int | None] = mapped_column(Integer, nullable=True)
    after_attendance: Mapped[float | None] = mapped_column(Float, nullable=True)
    after_assignment_completion: Mapped[float | None] = mapped_column(Float, nullable=True)
    after_test_average: Mapped[float | None] = mapped_column(Float, nullable=True)
    after_risk_score: Mapped[int | None] = mapped_column(Integer, nullable=True)

    intervention: Mapped[Intervention] = relationship(back_populates="followups")


class Notification(Base, TimestampMixin):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[int | None] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), nullable=True, index=True)
    alert_type: Mapped[str] = mapped_column(String(40), index=True)
    title: Mapped[str] = mapped_column(String(180))
    message: Mapped[str] = mapped_column(Text)
    risk_level: Mapped[str | None] = mapped_column(String(16), nullable=True)
    suggested_action: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    dedupe_key: Mapped[str] = mapped_column(String(160))

    user: Mapped[User] = relationship(back_populates="notifications")
    student: Mapped[Student | None] = relationship(back_populates="notifications")

    __table_args__ = (UniqueConstraint("user_id", "dedupe_key", name="uq_notification_user_key"),)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    action: Mapped[str] = mapped_column(String(80), index=True)
    entity_type: Mapped[str] = mapped_column(String(40))
    entity_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    details: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    user: Mapped[User | None] = relationship(back_populates="audit_logs")


class AppSetting(Base, TimestampMixin):
    __tablename__ = "app_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    key: Mapped[str] = mapped_column(String(60), unique=True, index=True)
    value: Mapped[dict] = mapped_column(JSON)
