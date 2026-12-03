import { useState } from "react";
import { useShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/States";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { download } from "@/lib/utils";
import { api } from "@/services/api";

interface ImportResult {
  imported_rows: number;
  created_students: number;
  updated_weeks: number;
  errors: { row: number; message: string }[];
  notices: string[];
}

export function DataManagement() {
  const { meta, reload } = useShell();
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const body = new FormData();
    body.append("file", file);
    try {
      setResult(await api<ImportResult>("/api/data/import", { method: "POST", body }));
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/data/generate", { method: "POST" });
      setConfirm(false);
      window.location.assign("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate data.");
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader title="Data management" description="Import a CSV, download the template, or rebuild the 72-student demonstration semester." />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold">Import CSV</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Required columns: student ID, name, class code, week, attendance, assignments assigned, assignments submitted, and test score. Invalid rows are skipped and listed. A duplicate student ID is kept only when the name matches.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void download("/api/data/template", "student_import_template.csv")}>Download template</Button>
            <label className="inline-flex h-10 cursor-pointer items-center rounded-lg bg-indigo-700 px-4 text-sm font-medium text-white hover:bg-indigo-800">
              {busy ? "Working…" : "Upload CSV"}
              <input className="hidden" type="file" accept=".csv,text/csv" onChange={(event) => void upload(event.target.files?.[0])} />
            </label>
          </div>
          <p className="mt-3 text-xs text-slate-500">Class codes in this semester: {meta.classes.map((item) => item.code).join(", ")}. Each week has 2 assignments.</p>
        </section>
        <section className="card p-5">
          <h2 className="font-semibold">Synthetic semester</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Generates 72 students and 14 weeks, including consistently strong students, declining attendance, missing work, falling tests, mixed problems, irregular weeks, and students who improve after support. This replaces the current academic records.
          </p>
          <Button className="mt-4" variant="danger" disabled={meta.user.role !== "admin" || busy} onClick={() => setConfirm(true)}>
            {meta.user.role === "admin" ? "Regenerate demo data" : "Only an administrator can regenerate"}
          </Button>
        </section>
      </div>
      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
      {result && (
        <section className="card mt-4 p-5">
          <h2 className="font-semibold">Import result</h2>
          <p className="mt-1 text-sm text-slate-600">{result.imported_rows} rows saved · {result.created_students} new students · {result.errors.length} rows rejected.</p>
          <ul className="mt-3 space-y-1 text-sm text-slate-600">
            {result.notices.map((notice) => <li key={notice}>{notice}</li>)}
            {result.errors.map((item) => <li key={`${item.row}-${item.message}`} className="text-red-700">Row {item.row}: {item.message}</li>)}
          </ul>
        </section>
      )}
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogTitle>Replace the demo semester?</DialogTitle>
          <DialogDescription>Students, weekly records, interventions, and alerts will be rebuilt. You will need to sign in again with the same demo password.</DialogDescription>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => void generate()}>Replace data</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
