import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  CalendarCheck2,
  HeartHandshake,
  MessageCircle,
  PlayCircle,
  ShieldAlert,
  Video,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { MovementBars, RiskDonut, TrendLine } from "@/components/charts/Charts";
import { useShell } from "@/components/layout/AppShell";
import { ErrorBlock, LoadingBlock } from "@/components/layout/States";
import { StudentTable } from "@/components/students/StudentTable";
import { useApiData } from "@/hooks/useApiData";
import { useAuth } from "@/hooks/useAuth";
import { useUnreadMessages } from "@/hooks/useUnreadMessages";
import { cn, greeting } from "@/lib/utils";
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
  const { user } = useAuth();
  const unread = useUnreadMessages();
  const [classId, setClassId] = useState("");
  const query = classId ? `?class_id=${classId}` : "";
  const summary = useApiData<Summary>(`/api/dashboard/summary${query}`);
  const trends = useApiData<Trends>(`/api/dashboard/trends${query}`);
  const attention = useApiData<{ students: StudentRow[] }>(`/api/dashboard/attention${query}`);

  if (summary.loading || trends.loading || attention.loading) return <LoadingBlock />;
  if (summary.error || !summary.data) return <ErrorBlock message={summary.error || "No summary."} onRetry={summary.reload} />;
  if (trends.error || !trends.data) return <ErrorBlock message={trends.error || "No trends."} onRetry={trends.reload} />;

  const high = summary.data.kpis.find((kpi) => kpi.key === "high")?.value ?? 0;
  const actions = [
    { to: "/online", icon: Video, title: "Online class", text: "Start or join a live class" },
    { to: "/attendance", icon: CalendarCheck2, title: "Mark attendance", text: "Open the lesson register" },
    { to: "/risk?category=high", icon: ShieldAlert, title: `${high} need a check-in`, text: "High screening scores this week" },
    { to: "/messages", icon: MessageCircle, title: unread ? `${unread} unread ${unread === 1 ? "message" : "messages"}` : "Messages", text: "Chat with students" },
    { to: "/replay", icon: PlayCircle, title: "Semester timeline", text: "Replay the early warning" },
  ];

  return (
    <div>
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative mb-5 overflow-hidden rounded-3xl bg-navy p-6 text-white shadow-xl shadow-indigo-950/10 sm:p-7"
      >
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-indigo-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-10 h-64 w-64 rounded-full bg-violet-500/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-medium text-indigo-200">
              {meta.term.name} · Week {meta.term.current_week} of {meta.term.total_weeks}
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              {greeting()}, {user?.full_name.replace(/^Dr\.\s*/, "").split(" ")[0]}
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
              Here is your semester at a glance. Start with the shortcuts, or scroll for the full picture. Every number comes from stored weekly records.
            </p>
          </div>
          <select className="field w-full border-white/10 bg-white/10 text-white sm:w-64 [&>option]:text-ink" value={classId} onChange={(event) => setClassId(event.target.value)} aria-label="Filter by class">
            <option value="">All classes</option>
            {meta.classes.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </div>
        <div className="relative mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {actions.map((action, index) => (
            <motion.div key={action.to} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + index * 0.06 }}>
              <Link to={action.to} className="group flex items-center gap-3 rounded-2xl bg-white/[0.07] p-4 ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:bg-white/[0.12]">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 to-violet-500 shadow-lg shadow-indigo-950/40">
                  <action.icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{action.title}</span>
                  <span className="block truncate text-xs text-slate-400">{action.text}</span>
                </span>
                <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-white" />
              </Link>
            </motion.div>
          ))}
        </div>
      </motion.section>
      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {summary.data.kpis.map((kpi, index) => (
          <motion.div key={kpi.key} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + index * 0.05 }}>
            <KpiCard kpi={kpi} />
          </motion.div>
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
    <article className="card h-full p-4 transition hover:-translate-y-0.5 hover:shadow-lg">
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
