from datetime import date

from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str
    password: str


class StudentCreate(BaseModel):
    student_code: str = Field(min_length=2, max_length=32)
    full_name: str = Field(min_length=2, max_length=120)
    email: str | None = None
    class_id: int
    enrollment_date: date


class StudentUpdate(BaseModel):
    full_name: str | None = None
    email: str | None = None
    class_id: int | None = None


class WeekInput(BaseModel):
    week: int = Field(ge=1, le=16)
    attendance_percent: float = Field(ge=0, le=100)
    assignments_submitted: int = Field(ge=0, le=20)
    test_score: float = Field(ge=0, le=100)


class InterventionCreate(BaseModel):
    student_id: int
    intervention_type: str
    intervention_date: date
    description: str = Field(min_length=3)
    mentor_name: str = Field(min_length=2, max_length=120)
    expected_improvement: str = Field(min_length=3)
    follow_up_date: date | None = None
    status: str = "planned"


class InterventionUpdate(BaseModel):
    intervention_type: str | None = None
    intervention_date: date | None = None
    description: str | None = None
    mentor_name: str | None = None
    expected_improvement: str | None = None
    follow_up_date: date | None = None
    status: str | None = None
    outcome_notes: str | None = None


class SettingsUpdate(BaseModel):
    recent_window_weeks: int
    trend_threshold: float
    attendance_bands: list[dict]
    missed_bands: list[dict]
    test_bands: list[dict]
    category_bands: list[dict]
    significant_risk_increase: float
    significant_attendance_drop: float
    significant_test_drop: float
    significant_assignment_drop: float
