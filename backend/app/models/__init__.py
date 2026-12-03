"""Import models so Alembic and create_all see every table."""

from app.models.entities import (
    AcademicTerm,
    AppSetting,
    Assignment,
    AssignmentSubmission,
    AuditLog,
    Intervention,
    InterventionFollowup,
    Notification,
    RiskFactor,
    SchoolClass,
    Student,
    TestScore,
    User,
    WeeklyAttendance,
    WeeklyRiskScore,
)

__all__ = [
    "AcademicTerm",
    "AppSetting",
    "Assignment",
    "AssignmentSubmission",
    "AuditLog",
    "Intervention",
    "InterventionFollowup",
    "Notification",
    "RiskFactor",
    "SchoolClass",
    "Student",
    "TestScore",
    "User",
    "WeeklyAttendance",
    "WeeklyRiskScore",
]
