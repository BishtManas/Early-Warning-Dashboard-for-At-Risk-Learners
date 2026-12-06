import { AnimatePresence, motion } from "framer-motion";
import { CalendarCheck2, Check, CheckCircle2, Clock3, Search, UserCheck, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useShell } from "@/components/layout/AppShell";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/layout/States";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/services/api";
import { cn } from "@/lib/utils";
import type { MarkStatus, Register } from "@/types";

const OPTIONS: { value: MarkStatus; label: string; icon: typeof Check; on: string }[] = [
  { value: "present", label: "Present", icon: Check, on: "bg-emerald-600 text-white shadow-emerald-200" },
  { value: "late", label: "Late", icon: Clock3, on: "bg-amber-500 text-white shadow-amber-200" },
  { value: "absent", label: "Absent", icon: X, on: "bg-rose-600 text-white shadow-rose-200" },
];

export function MarkAttendance() {
  const { meta, reload: reloadMeta } = useShell();
  const [classId, setClassId] = useState(String(meta.classes[0]?.id ?? ""));
  const [week, setWeek] = useState(meta.term.current_week ?? meta.term.total_weeks);
  const [lesson, setLesson] = useState(1);
  const [draft, setDraft] = useState<Record<number, MarkStatus>>({});
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const path = classId ? `/api/attendance/register?class_id=${classId}&week=${week}&session_number=${lesson}` : null;
  const register = useApiData<Register>(path);

  useEffect(() => {
    setDraft({});
    setSaveError(null);
  }, [path]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const rows = useMemo(() => {
    const data = register.data;
    if (!data) return [];
    return data.students.map((student) => ({ ...student, current: draft[student.id] ?? student.status }));
  }, [register.data, draft]);

  const changes = useMemo(
    () => rows.filter((row) => draft[row.id] !== undefined && draft[row.id] !== row.status),
    [rows, draft],
  );

  const counts = useMemo(() => {
    const tally = { present: 0, late: 0, absent: 0, unmarked: 0 };
    rows.forEach((row) => {
      if (row.current) tally[row.current] += 1;
      else tally.unmarked += 1;
    });
    return tally;
  }, [rows]);

  const filtered = rows.filter((row) => `${row.full_name} ${row.student_code}`.toLowerCase().includes(search.trim().toLowerCase()));
  const days = useMemo(() => {
    const groups: Record<string, Register["sessions"]> = {};
    register.data?.sessions.forEach((session) => {
      (groups[session.date] ??= []).push(session);
    });
    return Object.entries(groups);
  }, [register.data]);

  function setAll(status: MarkStatus) {
    setDraft(Object.fromEntries(rows.map((row) => [row.id, status])));
  }

  async function save() {
    if (!register.data || changes.length === 0) return;
    setSaving(true);
    setSaveError(null);
    try {
      const result = await api<{ message: string }>("/api/attendance/register", {
        method: "PUT",
        body: JSON.stringify({
          class_id: Number(classId),
          week,
          session_number: lesson,
          marks: changes.map((row) => ({ student_id: row.id, status: draft[row.id] })),
        }),
      });
      setToast(result.message);
      setDraft({});
      await register.reload();
      void reloadMeta();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save the register.");
    } finally {
      setSaving(false);
    }
  }

  const total = rows.length || 1;

  return (
    <div className="pb-24">
      <PageHeader title="Mark attendance" description="Pick a class and a lesson, then tap each student. Late counts as attended. Saving updates the weekly attendance and the screening score straight away.">
        <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-[220px_140px]">
          <select className="field" value={classId} onChange={(event) => setClassId(event.target.value)} aria-label="Class">
            {meta.classes.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
          <select className="field" value={week} onChange={(event) => { setWeek(Number(event.target.value)); setLesson(1); }} aria-label="Week">
            {Array.from({ length: meta.term.total_weeks }, (_, index) => index + 1).map((value) => (
              <option key={value} value={value}>Week {value}</option>
            ))}
          </select>
        </div>
      </PageHeader>

      {register.loading && !register.data && <LoadingBlock />}
      {register.error && <ErrorBlock message={register.error} onRetry={register.reload} />}

      {register.data && (
        <>
          <section className="card mb-4 overflow-x-auto p-4">
            <div className="flex min-w-max gap-3">
              {days.map(([date, sessions]) => (
                <div key={date} className="rounded-2xl bg-slate-50 p-2">
                  <p className="px-1 pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {sessions[0].day} · {new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                  </p>
                  <div className="flex gap-2">
                    {sessions.map((session) => {
                      const selected = session.number === lesson;
                      return (
                        <button
                          key={session.id}
                          onClick={() => setLesson(session.number)}
                          className={cn(
                            "relative w-24 rounded-xl border px-3 py-2 text-left transition",
                            selected ? "border-indigo-600 bg-white shadow-md shadow-indigo-100" : "border-transparent bg-white/70 hover:bg-white",
                          )}
                        >
                          {selected && <motion.span layoutId="lesson-ring" className="absolute inset-0 rounded-xl ring-2 ring-indigo-500" />}
                          <span className="block text-xs font-semibold text-slate-900">Period {session.period}</span>
                          <span className="block text-[11px] text-slate-500">
                            {session.marked ? `${session.present}/${session.marked} in` : "Not marked"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Tally label="Present" value={counts.present} total={total} tone="bg-emerald-500" icon={UserCheck} />
            <Tally label="Late" value={counts.late} total={total} tone="bg-amber-500" icon={Clock3} />
            <Tally label="Absent" value={counts.absent} total={total} tone="bg-rose-500" icon={X} />
            <Tally label="Not marked" value={counts.unmarked} total={total} tone="bg-slate-400" icon={CalendarCheck2} />
          </section>

          <section className="card overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold">{register.data.class.name}</h2>
                <p className="text-sm text-slate-500">
                  {register.data.session.day} {new Date(register.data.session.date).toLocaleDateString(undefined, { day: "numeric", month: "long" })} · Period {register.data.session.period} · {rows.length} students
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input className="field h-9 w-full pl-9 sm:w-48" placeholder="Find a student" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Find a student" />
                </div>
                <Button variant="outline" size="sm" className="h-9" onClick={() => setAll("present")}>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Mark all present
                </Button>
              </div>
            </div>
            <ul className="divide-y divide-slate-100">
              {filtered.map((row, index) => {
                const dirty = draft[row.id] !== undefined && draft[row.id] !== row.status;
                return (
                  <motion.li
                    key={row.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(index * 0.015, 0.25) }}
                    className={cn("flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center", dirty && "bg-indigo-50/50")}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar name={row.full_name} size="sm" />
                      <div className="min-w-0">
                        <Link to={`/students/${row.id}`} className="block truncate text-sm font-medium text-slate-900 hover:text-indigo-700">
                          {row.full_name}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {row.student_code} · This week {row.week_attendance === null ? "—" : `${row.week_attendance}%`}
                          {dirty && <span className="ml-2 font-medium text-indigo-700">Unsaved</span>}
                        </p>
                      </div>
                    </div>
                    <div className="grid w-full grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 sm:flex sm:w-auto" role="radiogroup" aria-label={`Attendance for ${row.full_name}`}>
                      {OPTIONS.map((option) => {
                        const on = row.current === option.value;
                        return (
                          <button
                            key={option.value}
                            role="radio"
                            aria-checked={on}
                            onClick={() => setDraft((current) => ({ ...current, [row.id]: option.value }))}
                            className={cn(
                              "flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition sm:px-3 sm:py-1.5",
                              on ? cn(option.on, "shadow-md") : "text-slate-600 hover:bg-white",
                            )}
                          >
                            <option.icon className="h-3.5 w-3.5" />
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </motion.li>
                );
              })}
            </ul>
          </section>
        </>
      )}

      <AnimatePresence>
        {(changes.length > 0 || saveError) && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed inset-x-4 bottom-4 z-30 mx-auto flex max-w-2xl flex-col gap-3 rounded-2xl bg-navy p-4 text-white shadow-2xl sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="text-sm font-semibold">{changes.length} unsaved {changes.length === 1 ? "mark" : "marks"}</p>
              <p className="text-xs text-slate-300">{saveError ?? "Saving recalculates attendance and the screening score for these students."}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" className="text-slate-200 hover:bg-white/10" onClick={() => setDraft({})}>Discard</Button>
              <Button className="bg-white text-navy hover:bg-slate-100" onClick={() => void save()} disabled={saving || changes.length === 0}>
                {saving ? "Saving…" : "Save register"}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            className="fixed right-4 top-20 z-40 flex max-w-sm items-start gap-3 rounded-2xl border border-emerald-200 bg-white p-4 shadow-xl"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <p className="text-sm text-slate-700">{toast}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Tally({ label, value, total, tone, icon: Icon }: { label: string; value: number; total: number; tone: string; icon: typeof Check }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-600">{label}</p>
        <Icon className="h-4 w-4 text-slate-400" />
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <motion.div className={cn("h-full rounded-full", tone)} initial={false} animate={{ width: `${(value / total) * 100}%` }} transition={{ type: "spring", stiffness: 160, damping: 22 }} />
      </div>
    </div>
  );
}
