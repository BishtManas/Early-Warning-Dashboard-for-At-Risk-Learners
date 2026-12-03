import { Activity, HeartHandshake, ShieldAlert, TrendingDown, TrendingUp, Users } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { MovementBars, RiskDonut, TrendLine } from "@/components/charts/Charts";
import { useShell } from "@/components/layout/AppShell";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/layout/States";
import { StudentTable } from "@/components/students/StudentTable";
import { useApiData } from "@/hooks/useApiData";
import { cn } from "@/lib/utils";
import type { Kpi, StudentRow, Summary, Trends } from "@/types";

const ICONS = {
  total: Users,
  high: ShieldAlert,
  medium: Activity,
  low: TrendingDown,
  improving: TrendingUp,
  interventions: HeartHandshake,
};

export function Dashboard() {
  const { meta } = useShell();
  const [classId, setClassId] = useState("");
  const query = classId ? `?class_id=${classId}` : "";
  const summary = useApiData<Summary>(`/api/dashboard/summary${query}`);
  const trends = useApiData<Trends>(`/api/dashboard/trends${query}`);
  const attention = useApiData<{ students: StudentRow[] }>(`/api/dashboard/attention${query}`);

  if (summary.loading || trends.loading || attention.loading) return <LoadingBlock />;
  if (summary.error || !summary.data) return <ErrorBlock message={summary.error || "No summary."} onRetry={summary.reload} />;
  if (trends.error || !trends.data) return <ErrorBlock message={trends.error || "No trends."} onRetry={trends.reload} />;

  return (
    <div>
      <PageHeader title="Overview" description="A screening view of this semester. Numbers come from the stored weekly records, not from sample charts.">
        <select className="field w-full sm:w-64" value={classId} onChange={(event) => setClassId(event.target.value)} aria-label="Filter by class">
          <option value="">All classes</option>
          {meta.classes.map((item) => (
            <option key={item.id} value={item.id}>{item.name}</option>
          ))}
        </select>
      </PageHeader>
      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {summary.data.kpis.map((kpi) => (
          <KpiCard key={kpi.key} kpi={kpi} />
        ))}
      </div>
      <div className="mb-4 grid gap-4 xl:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold">Student risk distribution</h2>
          <p className="mb-2 text-sm text-slate-500">Week {summary.data.week}. Share of students in each band.</p>
          <RiskDonut data={summary.data.distribution} />
        </section>
        <section className="card p-5">
          <h2 className="font-semibold">Weekly risk movement</h2>
          <p className="mb-2 text-sm text-slate-500">{trends.data.movement_summary}</p>
          <MovementBars data={trends.data.risk_movement} />
        </section>
        <section className="card p-5">
          <h2 className="font-semibold">Academic performance trend</h2>
          <p className="mb-2 text-sm text-slate-500">Average weekly test score. Filter the class above.</p>
          <TrendLine data={trends.data.performance_trend} dataKey="average_score" name="Average test" color="#4338ca" />
        </section>
        <section className="card p-5">
          <h2 className="font-semibold">Attendance trend</h2>
          <p className="mb-2 text-sm text-slate-500">Average weekly attendance percentage.</p>
          <TrendLine data={trends.data.attendance_trend} dataKey="average_attendance" name="Average attendance" color="#0891b2" />
        </section>
      </div>
      <section className="card mb-4 overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-5">
          <div>
            <h2 className="font-semibold">Students requiring attention</h2>
            <p className="text-sm text-slate-500">Highest screening scores this week.</p>
          </div>
          <Link to="/risk" className="text-sm font-medium text-indigo-700">Open risk analysis</Link>
        </div>
        <StudentTable rows={attention.data?.students ?? []} />
      </section>
      <section className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold">Semester story</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
            Rahul Sharma starts the semester in the healthy range. Play the timeline to see the week his calculated score leaves the low band, then the week it reaches high risk, several weeks before finals.
          </p>
        </div>
        <Link to="/replay" className="inline-flex h-10 items-center justify-center rounded-lg bg-indigo-700 px-4 text-sm font-medium text-white hover:bg-indigo-800">
          Play the timeline
        </Link>
      </section>
      <p className="mt-4 text-xs leading-5 text-slate-500">{summary.data.disclaimer}</p>
    </div>
  );
}

function KpiCard({ kpi }: { kpi: Kpi }) {
  const Icon = ICONS[kpi.key as keyof typeof ICONS] ?? Users;
  return (
    <article className="card p-4">
      <div className="flex items-start justify-between">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-50 text-indigo-700">
          <Icon className="h-4 w-4" />
        </div>
        <span className={cn("text-xs font-medium", kpi.tone === "good" && "text-emerald-700", kpi.tone === "bad" && "text-red-700", kpi.tone === "neutral" && "text-slate-500")}>
          {kpi.delta_text}
        </span>
      </div>
      <p className="mt-4 text-3xl font-semibold tabular-nums tracking-tight">{kpi.value}</p>
      <p className="mt-1 text-sm font-medium text-slate-800">{kpi.label}</p>
      <p className="text-xs text-slate-500">{kpi.hint}</p>
    </article>
  );
}
