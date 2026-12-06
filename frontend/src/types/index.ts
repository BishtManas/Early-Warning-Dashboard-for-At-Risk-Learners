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
  role: "admin" | "teacher" | "student";
  student_id: number | null;
}

export interface ChatMessage {
  id: number;
  body: string;
  sender_id: number;
  from_me: boolean;
  created_at: string;
  read: boolean;
}

export interface ChatContact {
  id: number;
  full_name: string;
  role: User["role"];
  subtitle: string;
  student_id: number | null;
  unread: number;
  last_message: ChatMessage | null;
}

export interface Note {
  id: number;
  title: string;
  subject: string;
  body: string;
  pinned: boolean;
  class_id: number | null;
  class_name: string;
  author_id: number | null;
  author_name: string;
  created_at: string;
  updated_at: string;
  is_new: boolean;
  can_edit: boolean;
  has_file: boolean;
  file_name: string | null;
  file_size: number | null;
}

export interface NoteList {
  items: Note[];
  subjects: string[];
  unread: number;
}

export interface OnlineAttendee {
  user_id: number;
  full_name: string;
  role: User["role"];
  joined_at: string;
}

export interface OnlineSession {
  id: number;
  title: string;
  subject: string;
  description: string;
  class_id: number | null;
  class_name: string;
  host_id: number | null;
  host_name: string;
  starts_at: string;
  duration_minutes: number;
  status: "scheduled" | "live" | "ended" | "cancelled";
  started_at: string | null;
  ended_at: string | null;
  can_manage: boolean;
  you_joined: boolean;
  joined_count: number;
  attendees?: OnlineAttendee[];
}

export interface OnlineClassList {
  items: OnlineSession[];
  live: number;
}

export interface OnlineTicket {
  domain: string;
  room: string;
  display_name: string;
  session: OnlineSession;
}

export type MarkStatus = "present" | "late" | "absent";

export interface LessonSession {
  id: number;
  week: number;
  number: number;
  date: string;
  day: string;
  period: number;
  marked: number | null;
  present: number | null;
  status?: MarkStatus | null;
}

export interface Register {
  class: { id: number; code: string; name: string };
  week: number;
  total_weeks: number;
  session: LessonSession;
  sessions: LessonSession[];
  students: {
    id: number;
    student_code: string;
    full_name: string;
    status: MarkStatus | null;
    week_attendance: number | null;
  }[];
}

export interface StudentOverview {
  student: {
    id: number;
    full_name: string;
    student_code: string;
    email: string | null;
    class_name: string;
    department: string;
  };
  term: { name: string; total_weeks: number; current_week: number };
  window_weeks: number;
  totals: {
    lessons_attended: number;
    lessons_held: number;
    attendance_percent: number | null;
    assignments_submitted: number;
    assignments_assigned: number;
    test_average: number | null;
    latest_test: number | null;
    best_test: number | null;
  };
  goals: { key: string; label: string; target: string; value: string; met: boolean }[];
  series: { week: number; attendance: number; assignments: number; test_score: number | null }[];
  support: {
    id: number;
    type: string;
    date: string;
    mentor: string | null;
    follow_up_date: string | null;
    status: string;
  }[];
}

export interface StudentWeek {
  week: number;
  total_weeks: number;
  sessions: LessonSession[];
  weeks: { week: number; attended: number; held: number; percent: number }[];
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
  account_user_id: number | null;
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
