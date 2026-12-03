INTERVENTION_TYPES = [
    ("mentor_conversation", "Mentor conversation"),
    ("extra_classes", "Extra classes"),
    ("assignment_support", "Assignment support"),
    ("guardian_meeting", "Parent or guardian meeting"),
    ("academic_counseling", "Academic counseling"),
    ("study_plan", "Study plan recommendation"),
    ("other", "Other"),
]

INTERVENTION_TYPE_LABELS = dict(INTERVENTION_TYPES)
INTERVENTION_STATUSES = ("planned", "in_progress", "completed")

MOVEMENT_PAIRS = [
    ("low", "medium", "low_to_medium", "Low to medium"),
    ("medium", "high", "medium_to_high", "Medium to high"),
    ("low", "high", "low_to_high", "Low to high"),
    ("high", "medium", "high_to_medium", "High to medium"),
    ("medium", "low", "medium_to_low", "Medium to low"),
    ("high", "low", "high_to_low", "High to low"),
]

CLASSES_HELD_PER_WEEK = 10
ASSIGNMENTS_PER_WEEK = 2
ASSIGNMENT_TITLES = ("Practice set A", "Practice set B")
TEST_NAME = "Weekly check"
SPOTLIGHT_NAME = "Rahul Sharma"
