import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { RiskBadge, TrendMark } from "@/components/students/RiskBadge";
import type { StudentRow } from "@/types";

export function StudentTable({ rows, weekQuery = "" }: { rows: StudentRow[]; weekQuery?: string }) {
  const navigate = useNavigate();
  if (!rows.length) {
    return <p className="px-4 py-10 text-center text-sm text-slate-500">No students match these filters.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="text-xs uppercase tracking-wide text-slate-500">
          <tr className="border-b border-slate-100">
            <th className="px-4 py-3 font-medium">Student</th>
            <th className="px-3 py-3 font-medium">Class</th>
            <th className="px-3 py-3 font-medium">Attendance</th>
            <th className="px-3 py-3 font-medium">Assignments</th>
            <th className="px-3 py-3 font-medium">Tests</th>
            <th className="px-3 py-3 font-medium">Score</th>
            <th className="px-3 py-3 font-medium">Level</th>
            <th className="px-3 py-3 font-medium">Change</th>
            <th className="px-4 py-3 font-medium" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-slate-50 hover:bg-slate-50/80">
              <td className="px-4 py-3">
                <div className="font-medium text-slate-900">{row.full_name}</div>
                <div className="text-xs text-slate-500">{row.student_code}</div>
              </td>
              <td className="px-3 py-3 text-slate-600">{row.class_code}</td>
              <td className="px-3 py-3 tabular-nums">{row.attendance_percent ?? "—"}%</td>
              <td className="px-3 py-3 tabular-nums">{row.assignment_completion ?? "—"}%</td>
              <td className="px-3 py-3 tabular-nums">{row.test_average ?? "—"}</td>
              <td className="px-3 py-3 font-medium tabular-nums">{row.score ?? "—"}</td>
              <td className="px-3 py-3">
                <RiskBadge level={row.category} />
              </td>
              <td className="px-3 py-3">
                <TrendMark trend={row.trend} change={row.score_change} />
              </td>
              <td className="px-4 py-3 text-right">
                <Button size="sm" variant="outline" onClick={() => navigate(`/students/${row.id}${weekQuery}`)}>
                  Profile
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
