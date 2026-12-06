import * as Tabs from "@radix-ui/react-tabs";
import { MessageCircle } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ComparisonChart, TrendLine } from "@/components/charts/Charts";
import { InterventionDialog } from "@/components/interventions/InterventionDialog";
import { ErrorBlock, LoadingBlock } from "@/components/layout/States";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { RiskBadge, TrendMark } from "@/components/students/RiskBadge";
import { RiskBreakdown } from "@/components/students/RiskBreakdown";
import { useApiData } from "@/hooks/useApiData";
import { patternLabel, titleCase } from "@/lib/utils";
import { api } from "@/services/api";
import type { Profile } from "@/types";

export function StudentProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const week = params.get("week");
  const path = id ? `/api/students/${id}${week ? `?week=${week}` : ""}` : null;
  const result = useApiData<Profile>(path);
  const [range, setRange] = useState<"all" | "6" | "4">("all");
  const [supportOpen, setSupportOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  if (result.loading || !result.data) {
    if (result.error) return <ErrorBlock message={result.error} onRetry={result.reload} />;
    return <LoadingBlock />;
  }
  const profile = result.data;
  const student = profile.student;
  const length = range === "all" ? profile.series.length : Number(range);
  const series = profile.series.slice(-length);

  async function saveIdentity(event: FormEvent) {
    event.preventDefault();
    setEditing(true);
    try {
      await api(`/api/students/${student.id}`, { method: "PUT", body: JSON.stringify({ full_name: name || student.full_name, email }) });
      setEditOpen(false);
      await result.reload();
    } finally {
      setEditing(false);
    }
  }

  return (
    <div>
      <Link to="/students" className="text-sm text-indigo-700">Back to students</Link>
      <section className="card mt-3 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">{student.class_name}</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">{student.full_name}</h1>
            <p className="mt-1 text-sm text-slate-500">{student.student_code} · {student.email || "No email"} · Enrolled {student.enrollment_date}</p>
            <p className="mt-2 text-xs text-slate-500">Synthetic pattern: {patternLabel(student.synthetic_pattern)}. This describes the demo record, not a judgment.</p>
          </div>
          <div className="text-left lg:text-right">
            <p className="text-4xl font-semibold tabular-nums">{student.score ?? "—"}<span className="text-lg text-slate-400">/100</span></p>
            <div className="mt-2 flex items-center gap-2 lg:justify-end">
              <RiskBadge level={student.category} />
              <TrendMark trend={student.trend} change={student.score_change} />
            </div>
            <p className="mt-1 text-xs text-slate-500">Week {profile.focus_week} of {profile.total_weeks}</p>
          </div>
        </div>
        {student.category_change && <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{student.category_change}</p>}
        <p className="mt-4 text-sm leading-6 text-slate-700">{profile.narrative}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => setSupportOpen(true)}>Record intervention</Button>
          <Button variant="outline" onClick={() => { setName(student.full_name); setEmail(student.email ?? ""); setEditOpen(true); }}>Edit details</Button>
          {profile.account_user_id && (
            <Button variant="outline" onClick={() => navigate(`/messages?with=${profile.account_user_id}`)}>
              <MessageCircle className="h-4 w-4" /> Message {student.full_name.split(" ")[0]}
            </Button>
          )}
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="card p-5">
          <h2 className="font-semibold">Why this score</h2>
          <p className="mb-4 text-sm text-slate-500">Each part uses the last {profile.window_weeks} weeks, including this one.</p>
          <RiskBreakdown factors={student.factors} score={student.score} />
          <div className="mt-4">
            <p className="text-sm font-medium">Suggested support</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
              {student.suggestions.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        </section>
        <section className="card p-5">
          <h2 className="font-semibold">A second estimate</h2>
          {profile.model_estimate ? (
            <>
              <p className="mt-3 text-3xl font-semibold tabular-nums">{Math.round(profile.model_estimate.probability_high_by_week_8 * 100)}%</p>
              <p className="text-sm text-slate-500">Chance the week-8 score would be high, judged from week-5 indicators.</p>
              <p className="mt-3 text-sm leading-6 text-slate-600">{profile.model_estimate.note}</p>
              <p className="mt-2 text-xs text-slate-400">Fit agreement on the demo cohort: {Math.round(profile.model_estimate.training_agreement * 100)}% of {profile.model_estimate.samples} students.</p>
            </>
          ) : (
            <p className="mt-3 text-sm text-slate-500">The optional model is not available for this student yet.</p>
          )}
          <p className="mt-4 text-xs leading-5 text-slate-500">{student.disclaimer}</p>
        </section>
      </div>

      <Tabs.Root defaultValue="trends" className="mt-4">
        <Tabs.List className="mb-3 flex gap-2">
          {[["trends", "Trends"], ["history", "Weekly record"], ["support", "Interventions"]].map(([value, label]) => (
            <Tabs.Trigger key={value} value={value} className="rounded-full px-3 py-1.5 text-sm text-slate-600 data-[state=active]:bg-indigo-700 data-[state=active]:text-white">
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="trends" className="card p-5">
          <div className="mb-3 flex gap-2">
            {([["all", "Full semester"], ["6", "Last 6"], ["4", "Last 4"]] as const).map(([value, label]) => (
              <button key={value} className={`rounded-full px-3 py-1 text-xs ${range === value ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"}`} onClick={() => setRange(value)}>{label}</button>
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <ChartCard title="Weekly attendance"><TrendLine data={series} dataKey="attendance" name="Attendance" color="#4338ca" /></ChartCard>
            <ChartCard title="Weekly assignment completion"><TrendLine data={series} dataKey="assignment_completion" name="Submitted" color="#0891b2" /></ChartCard>
            <ChartCard title="Weekly test score"><TrendLine data={series} dataKey="test_score" name="Test" color="#7c3aed" /></ChartCard>
            <ChartCard title="Weekly risk score"><TrendLine data={series} dataKey="risk_score" name="Risk score" color="#e11d48" /></ChartCard>
          </div>
          <p className="mt-2 text-xs text-slate-500">Lines show each week on its own. The score in the header looks at the latest {profile.window_weeks} weeks together.</p>
        </Tabs.Content>
        <Tabs.Content value="history" className="card overflow-hidden">
          <WeekEditor studentId={student.id} weeks={profile.total_weeks} onSaved={result.reload} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr className="border-b">
                  {["Week", "Attendance", "Assignments", "Test", "Score", "Level", "Change"].map((heading) => <th key={heading} className="px-4 py-3 font-medium">{heading}</th>)}
                </tr>
              </thead>
              <tbody>
                {profile.history.map((row) => (
                  <tr key={row.week} className={row.week === profile.focus_week ? "bg-indigo-50/50" : ""}>
                    <td className="px-4 py-2">{row.week}</td>
                    <td className="px-4 py-2 tabular-nums">{row.attendance}%</td>
                    <td className="px-4 py-2 tabular-nums">{row.assignments_submitted}/{row.assignments_assigned}</td>
                    <td className="px-4 py-2 tabular-nums">{row.test_score}</td>
                    <td className="px-4 py-2 tabular-nums">{row.risk_score}</td>
                    <td className="px-4 py-2"><RiskBadge level={row.category} /></td>
                    <td className="px-4 py-2 text-xs text-slate-600">{row.category_change || titleCase(row.trend)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Tabs.Content>
        <Tabs.Content value="support" className="space-y-3">
          {profile.interventions.length === 0 && <div className="card p-6 text-sm text-slate-500">No support has been recorded yet.</div>}
          {profile.interventions.map((item) => (
            <article key={item.id} className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-medium">{item.intervention_label}</h3>
                <span className="text-xs uppercase tracking-wide text-slate-500">{titleCase(item.status)} · {item.intervention_date}</span>
              </div>
              <p className="mt-2 text-sm text-slate-600">{item.description}</p>
              <p className="mt-1 text-sm text-slate-500">Hoped for: {item.expected_improvement}</p>
              <p className="mt-3 text-sm font-medium">{item.evaluation.message}</p>
              {item.evaluation.evaluable && item.evaluation.before && item.evaluation.after && item.evaluation.deltas && (
                <>
                  <ComparisonChart before={item.evaluation.before} after={item.evaluation.after} />
                  <p className="text-sm text-slate-600">Risk score change: {item.evaluation.deltas.risk_score > 0 ? "+" : ""}{item.evaluation.deltas.risk_score}</p>
                </>
              )}
              <p className="mt-2 text-xs leading-5 text-slate-500">{item.evaluation.caveat}</p>
            </article>
          ))}
        </Tabs.Content>
      </Tabs.Root>

      <InterventionDialog open={supportOpen} onOpenChange={setSupportOpen} studentId={student.id} onSaved={result.reload} />
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogTitle>Edit student</DialogTitle>
          <DialogDescription>Name and email can change. The class stays fixed once weekly records exist.</DialogDescription>
          <form className="mt-4 grid gap-3" onSubmit={(event) => void saveIdentity(event)}>
            <input className="field" value={name} onChange={(event) => setName(event.target.value)} />
            <input className="field" placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} />
            <Button disabled={editing} type="submit">Save</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-1 text-sm font-medium text-slate-700">{title}</h3>
      {children}
    </div>
  );
}

function WeekEditor({ studentId, weeks, onSaved }: { studentId: number; weeks: number; onSaved: () => void }) {
  const [week, setWeek] = useState(weeks);
  const [attendance, setAttendance] = useState("90");
  const [submitted, setSubmitted] = useState("2");
  const [testScore, setTestScore] = useState("75");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    setMessage(null);
    try {
      await api(`/api/students/${studentId}/weeks/${week}`, {
        method: "PUT",
        body: JSON.stringify({
          week,
          attendance_percent: Number(attendance),
          assignments_submitted: Number(submitted),
          test_score: Number(testScore),
        }),
      });
      setMessage("Week saved. The risk score was recalculated.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the week.");
    }
  }

  return (
    <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-5">
      <select className="field" value={week} onChange={(event) => setWeek(Number(event.target.value))}>
        {Array.from({ length: weeks }, (_, index) => index + 1).map((value) => <option key={value} value={value}>Week {value}</option>)}
      </select>
      <input className="field" type="number" min={0} max={100} value={attendance} onChange={(event) => setAttendance(event.target.value)} aria-label="Attendance percent" placeholder="Attendance %" />
      <input className="field" type="number" min={0} max={2} value={submitted} onChange={(event) => setSubmitted(event.target.value)} aria-label="Assignments submitted of 2" placeholder="Submitted of 2" />
      <input className="field" type="number" min={0} max={100} value={testScore} onChange={(event) => setTestScore(event.target.value)} aria-label="Test score" placeholder="Test score" />
      <Button type="button" onClick={() => void save()}>Update week</Button>
      {message && <p className="text-sm text-emerald-700 md:col-span-5">{message}</p>}
      {error && <p className="text-sm text-red-600 md:col-span-5">{error}</p>}
    </div>
  );
}
