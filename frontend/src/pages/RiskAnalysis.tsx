import { useState } from "react";
import { useShell } from "@/components/layout/AppShell";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/layout/States";
import { RiskBadge, TrendMark } from "@/components/students/RiskBadge";
import { useApiData } from "@/hooks/useApiData";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { StudentRow } from "@/types";

export function RiskAnalysis() {
  const { meta } = useShell();
  const navigate = useNavigate();
  const [initial] = useSearchParams();
  const [sort, setSort] = useState("highest_risk");
  const [view, setView] = useState("");
  const [category, setCategory] = useState(initial.get("category") ?? "");
  const [classId, setClassId] = useState("");
  const [search, setSearch] = useState("");
  const params = new URLSearchParams({ sort });
  if (view) params.set("view", view);
  if (category) params.set("category", category);
  if (classId) params.set("class_id", classId);
  if (search.trim()) params.set("search", search.trim());
  const result = useApiData<{ students: StudentRow[]; counts: Record<string, number>; week: number; disclaimer: string }>(`/api/risk/analysis?${params.toString()}`);

  if (result.loading && !result.data) return <LoadingBlock />;
  if (result.error || !result.data) return <ErrorBlock message={result.error || "Could not rank students."} onRetry={result.reload} />;

  return (
    <div>
      <PageHeader title="Risk analysis" description={`Week ${result.data.week}. Students are ordered by the screening score. A rising score means the recent window got worse.`}>
        <div className="text-sm text-slate-500">
          {result.data.counts.high} high · {result.data.counts.medium} medium · {result.data.counts.low} low
        </div>
      </PageHeader>
      <div className="mb-4 grid gap-3 lg:grid-cols-5">
        <input className="field" placeholder="Search" value={search} onChange={(event) => setSearch(event.target.value)} />
        <select className="field" value={classId} onChange={(event) => setClassId(event.target.value)}>
          <option value="">All classes</option>
          {meta.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select className="field" value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">All levels</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select className="field" value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="highest_risk">Highest risk</option>
          <option value="fastest_decline">Fastest deterioration</option>
          <option value="improving">Largest improvement</option>
        </select>
        <select className="field" value={view} onChange={(event) => setView(event.target.value)}>
          <option value="">All movements</option>
          <option value="improving">Improving only</option>
          <option value="newly_high">Entered high risk this week</option>
        </select>
      </div>
      <div className="space-y-3">
        {result.data.students.map((student) => (
          <button key={student.id} className="card block w-full p-4 text-left hover:border-indigo-200" onClick={() => navigate(`/students/${student.id}`)}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium">{student.full_name}</p>
                <p className="text-xs text-slate-500">{student.student_code} · {student.class_name}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-lg font-semibold tabular-nums">{student.score}</span>
                <RiskBadge level={student.category} />
                <TrendMark trend={student.trend} change={student.score_change} />
              </div>
            </div>
            <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-3">
              <span>Attendance {student.attendance_points}/35</span>
              <span>Assignments {student.assignment_points}/25</span>
              <span>Tests {student.test_points}/40</span>
            </div>
            {student.category_change && <p className="mt-2 text-sm text-slate-700">{student.category_change}</p>}
            {student.reasons[0] && <p className="mt-1 text-sm text-slate-500">{student.reasons[0]}</p>}
          </button>
        ))}
        {result.data.students.length === 0 && <div className="card p-8 text-center text-sm text-slate-500">No students match.</div>}
      </div>
      <p className="mt-4 text-xs leading-5 text-slate-500">{result.data.disclaimer}</p>
    </div>
  );
}
