export type RiskLevel = "low" | "medium" | "high";
export type Trend = "improving" | "stable" | "declining";

export interface Factor {
  factor: "attendance" | "assignment" | "test";
  points: number;
  max_points: number;
  metric_value: number;
  metric_label: string;
  explanation: string;
}

export interface StudentRow {
  id: number;
  student_code: string;
  full_name: string;
  email: string | null;
  class_id: number;
  class_name: string;
  class_code: string;
  department: string;
  enrollment_date: string;
  synthetic_pattern: string | null;
  week: number | null;
  score: number | null;
  category: RiskLevel | null;
  trend: Trend | null;
  score_change: number | null;
  attendance_percent: number | null;
  missed_percent: number | null;
  assignment_completion: number | null;
  test_average: number | null;
  attendance_points: number | null;
  assignment_points: number | null;
  test_points: number | null;
  factors: Factor[];
  reasons: string[];
  suggestions: string[];
  category_change: string | null;
  disclaimer: string;
  window_weeks: number | null;
  weekly_attendance: number | null;
  weekly_assignment_completion: number | null;
  weekly_test_score: number | null;
}

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: "admin" | "teacher";
}

export interface SchoolClass {
  id: number;
  code: string;
  name: string;
  department: string;
}

export interface Term {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  total_weeks: number;
  current_week: number | null;
  is_current: boolean;
}

export interface Meta {
  user: User;
  term: Term;
  classes: SchoolClass[];
  unread_notifications: number;
  disclaimer: string;
}

export interface Kpi {
  key: string;
  label: string;
  value: number;
  hint: string;
  delta: number | null;
  delta_text: string;
  tone: "good" | "bad" | "neutral";
}

export interface Summary {
  term: Term;
  week: number;
  kpis: Kpi[];
  distribution: { category: RiskLevel; count: number; percent: number }[];
  disclaimer: string;
}

export interface Trends {
  week: number;
  attendance_trend: { week: number; average_attendance: number }[];
  performance_trend: { week: number; average_score: number }[];
  risk_movement: { key: string; label: string; count: number; from: string; to: string }[];
  movement_summary: string;
}

export interface SeriesPoint {
  week: number;
  attendance: number;
  assignment_completion: number;
  test_score: number | null;
  risk_score: number;
  category: RiskLevel;
  trend: Trend;
}

export interface HistoryRow {
  week: number;
  attendance: number;
  assignments_submitted: number;
  assignments_assigned: number;
  assignment_completion: number;
  test_score: number | null;
  risk_score: number;
  category: RiskLevel;
  trend: Trend;
  score_change: number | null;
  category_change: string | null;
}

export interface Evaluation {
  evaluable: boolean;
  message: string;
  caveat: string;
  before?: { week: number; attendance: number; assignment_completion: number; test_average: number; risk_score: number };
  after?: { week: number; attendance: number; assignment_completion: number; test_average: number; risk_score: number };
  deltas?: { attendance: number; assignment_completion: number; test_average: number; risk_score: number };
}

export interface Intervention {
  id: number;
  student_id: number;
  student_name: string;
  student_code: string;
  class_name: string;
  intervention_type: string;
  intervention_label: string;
  intervention_date: string;
  description: string;
  mentor_name: string;
  expected_improvement: string;
  follow_up_date: string | null;
  status: "planned" | "in_progress" | "completed";
  followups: { id: number; followup_date: string; notes: string; outcome: string | null }[];
  evaluation: Evaluation;
}

export interface Profile {
  student: StudentRow;
  focus_week: number | null;
  total_weeks: number;
  series: SeriesPoint[];
  narrative: string;
  interventions: Intervention[];
  history: HistoryRow[];
  model_estimate: {
    probability_high_by_week_8: number;
    training_agreement: number;
    samples: number;
    note: string;
  } | null;
  window_weeks: number;
}

export interface Replay {
  term: Term;
  week: number;
  total_weeks: number;
  counts: Record<RiskLevel, number>;
  students: StudentRow[];
  newly_flagged: StudentRow[];
  movement: { summary: string };
  spotlight: {
    student: StudentRow;
    strip: { week: number; category: RiskLevel; score: number }[];
    explanation: string;
    first_flag_week: number | null;
    first_high_week: number | null;
  } | null;
}

export interface NotificationItem {
  id: number;
  alert_type: string;
  title: string;
  message: string;
  risk_level: RiskLevel | null;
  suggested_action: string | null;
  is_read: boolean;
  created_at: string;
  student_id: number | null;
  student_name: string | null;
  student_code: string | null;
}

export interface SettingsPayload {
  recent_window_weeks: number;
  trend_threshold: number;
  attendance_bands: { min_inclusive: number; points: number }[];
  missed_bands: { max_inclusive: number; points: number }[];
  test_bands: { min_inclusive: number; points: number }[];
  category_bands: { max_inclusive: number; label: string }[];
  significant_risk_increase: number;
  significant_attendance_drop: number;
  significant_test_drop: number;
  significant_assignment_drop: number;
}

export interface ReportTable {
  type: string;
  title: string;
  summary: string;
  window: string;
  columns: { key: string; label: string }[];
  rows: (string | number | null)[][];
}
