import { motion } from "framer-motion";
import { Check, Clock3, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/layout/States";
import { useApiData } from "@/hooks/useApiData";
import { cn } from "@/lib/utils";
import type { LessonSession, StudentWeek } from "@/types";

const STATUS = {
  present: { label: "Present", icon: Check, chip: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  late: { label: "Late", icon: Clock3, chip: "bg-amber-50 text-amber-700 ring-amber-200" },
  absent: { label: "Absent", icon: X, chip: "bg-rose-50 text-rose-700 ring-rose-200" },
} as const;

export function StudentAttendance() {
  const [week, setWeek] = useState<number | null>(null);
  const { data, error, loading, reload } = useApiData<StudentWeek>(week ? `/api/me/attendance?week=${week}` : "/api/me/attendance");

  useEffect(() => {
    if (data && week === null) setWeek(data.week);
  }, [data, week]);

  const days = useMemo(() => {
    const groups: Record<string, LessonSession[]> = {};
    data?.sessions.forEach((session) => {
      (groups[session.date] ??= []).push(session);
    });
    return Object.entries(groups);
  }, [data]);

  if (loading && !data) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error || "No attendance yet."} onRetry={reload} />;

  const summary = data.weeks.find((row) => row.week === data.week);

  return (
    <div>
      <PageHeader title="My attendance" description="Every lesson your teachers have marked this term. Late still counts as attended." />

      <section className="card mb-4 p-4">
        <p className="mb-3 text-sm font-medium text-slate-600">Pick a week</p>
        <div className="flex items-end gap-2 overflow-x-auto pb-1">
          {data.weeks.map((row) => {
            const selected = row.week === data.week;
            return (
              <button key={row.week} onClick={() => setWeek(row.week)} className="group flex w-11 shrink-0 flex-col items-center gap-1.5" aria-label={`Week ${row.week}, ${row.percent}%`}>
                <div className="flex h-20 w-full items-end overflow-hidden rounded-lg bg-slate-100">
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${row.percent}%` }}
                    transition={{ delay: row.week * 0.03, type: "spring", stiffness: 120, damping: 18 }}
                    className={cn("w-full rounded-lg", selected ? "bg-gradient-to-t from-teal-600 to-emerald-400" : "bg-teal-200 group-hover:bg-teal-300")}
                  />
                </div>
                <span className={cn("text-xs tabular-nums", selected ? "font-semibold text-teal-800" : "text-slate-500")}>W{row.week}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card p-5">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Week {data.week}</h2>
          {summary && (
            <p className="text-sm text-slate-600">
              <span className="font-semibold text-slate-900">{summary.attended}</span> of {summary.held} lessons attended · {summary.percent}%
            </p>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {days.map(([date, sessions], dayIndex) => (
            <motion.div
              key={date}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: dayIndex * 0.05 }}
              className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{sessions[0].day}</p>
              <p className="mb-3 text-sm font-medium text-slate-800">{new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</p>
              <div className="space-y-2">
                {sessions.map((session) => {
                  const status = session.status ? STATUS[session.status] : null;
                  return (
                    <div key={session.id} className="flex items-center justify-between rounded-xl bg-white px-3 py-2 shadow-sm">
                      <span className="text-xs text-slate-500">Period {session.period}</span>
                      {status ? (
                        <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1", status.chip)}>
                          <status.icon className="h-3 w-3" /> {status.label}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">Not marked</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          ))}
        </div>
        <p className="mt-4 text-xs text-slate-500">If a mark looks wrong, message your teacher and they can correct the register.</p>
      </section>
    </div>
  );
}
