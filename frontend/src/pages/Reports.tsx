import { useState } from "react";
import { useShell } from "@/components/layout/AppShell";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/layout/States";
import { Button } from "@/components/ui/button";
import { useApiData } from "@/hooks/useApiData";
import { download } from "@/lib/utils";
import type { ReportTable } from "@/types";

const TYPES = [
  ["class-risk", "Class risk", "Who is in each band right now."],
  ["high-risk", "High risk", "Students at or above the high-risk cutoff."],
  ["attendance", "Attendance", "Recent attendance used in the score."],
  ["assignments", "Assignments", "Recent assignment completion."],
  ["performance", "Performance", "Recent test averages."],
  ["interventions", "Interventions", "Support actions and the change observed afterwards."],
  ["risk-movement", "Risk movement", "How many students changed band this week."],
];

export function Reports() {
  const { meta } = useShell();
  const [type, setType] = useState("class-risk");
  const [classId, setClassId] = useState("");
  const [fromDate, setFromDate] = useState(meta.term.start_date);
  const [toDate, setToDate] = useState(meta.term.end_date);
  const [error, setError] = useState<string | null>(null);
  const params = new URLSearchParams();
  if (classId) params.set("class_id", classId);
  if (fromDate) params.set("from_date", fromDate);
  if (toDate) params.set("to_date", toDate);
  const report = useApiData<ReportTable>(`/api/reports/${type}?${params.toString()}`);

  async function exportFile(kind: "csv" | "pdf") {
    setError(null);
    try {
      await download(`/api/reports/${type}?${params.toString()}&export=${kind}`, `${type}.${kind}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed.");
    }
  }

  return (
    <div>
      <PageHeader title="Reports and analytics" description="Preview a report, then download the same table as CSV or PDF." />
      <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {TYPES.map(([value, label]) => (
          <button key={value} className={`card p-4 text-left ${type === value ? "ring-2 ring-indigo-200" : ""}`} onClick={() => setType(value)}>
            <p className="font-medium">{label}</p>
            <p className="mt-1 text-xs text-slate-500">{TYPES.find((item) => item[0] === value)?.[2]}</p>
          </button>
        ))}
      </div>
      <div className="mb-4 grid gap-3 md:grid-cols-4">
        <select className="field" value={classId} onChange={(event) => setClassId(event.target.value)}>
          <option value="">All classes</option>
          {meta.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <input className="field" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} aria-label="From date" />
        <input className="field" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} aria-label="To date" />
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void exportFile("csv")}>CSV</Button>
          <Button variant="outline" onClick={() => void exportFile("pdf")}>PDF</Button>
        </div>
      </div>
      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
      {report.loading && <LoadingBlock />}
      {report.error && <ErrorBlock message={report.error} onRetry={report.reload} />}
      {report.data && (
        <section className="card overflow-hidden">
          <div className="px-5 pt-5">
            <h2 className="font-semibold">{report.data.title}</h2>
            <p className="text-sm text-slate-500">{report.data.window}</p>
            <p className="mt-2 text-sm leading-6 text-slate-700">{report.data.summary}</p>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-y text-xs uppercase text-slate-500">
                  {report.data.columns.map((column) => <th key={column.key} className="px-4 py-3 font-medium">{column.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {report.data.rows.slice(0, 40).map((row, index) => (
                  <tr key={index} className="border-b border-slate-50">
                    {row.map((cell, cellIndex) => <td key={cellIndex} className="px-4 py-2">{cell ?? ""}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.data.rows.length > 40 && <p className="px-5 py-3 text-xs text-slate-500">Showing 40 of {report.data.rows.length} rows. The download includes every row.</p>}
        </section>
      )}
    </div>
  );
}
