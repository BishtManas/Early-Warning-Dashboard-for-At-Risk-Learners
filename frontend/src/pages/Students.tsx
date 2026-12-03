import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useShell } from "@/components/layout/AppShell";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/layout/States";
import { StudentTable } from "@/components/students/StudentTable";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/services/api";
import type { StudentRow } from "@/types";

export function Students() {
  const { meta } = useShell();
  const [search, setSearch] = useState("");
  const [classId, setClassId] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const params = new URLSearchParams({ page: String(page), page_size: "12" });
  if (search.trim()) params.set("search", search.trim());
  if (classId) params.set("class_id", classId);
  if (category) params.set("category", category);
  const result = useApiData<{ items: StudentRow[]; total: number; page_size: number }>(`/api/students?${params.toString()}`);

  if (result.loading && !result.data) return <LoadingBlock />;
  if (result.error || !result.data) return <ErrorBlock message={result.error || "Could not load students."} onRetry={result.reload} />;
  const pages = Math.max(1, Math.ceil(result.data.total / result.data.page_size));

  return (
    <div>
      <PageHeader title="Students" description="Search the cohort, filter by class or risk band, and open a profile.">
        <Button onClick={() => setOpen(true)}>Add student</Button>
      </PageHeader>
      <div className="mb-4 grid gap-3 md:grid-cols-3">
        <input className="field" placeholder="Name or student ID" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        <select className="field" value={classId} onChange={(event) => { setClassId(event.target.value); setPage(1); }}>
          <option value="">All classes</option>
          {meta.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select className="field" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
          <option value="">All risk levels</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>
      <div className="card overflow-hidden">
        <StudentTable rows={result.data.items} />
        <div className="flex items-center justify-between px-4 py-3 text-sm text-slate-500">
          <span>{result.data.total} students</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button>
            <span className="grid place-items-center px-2">{page} / {pages}</span>
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Next</Button>
          </div>
        </div>
      </div>
      <AddStudentDialog open={open} onOpenChange={setOpen} onSaved={result.reload} />
    </div>
  );
}

function AddStudentDialog({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  const { meta } = useShell();
  const [form, setForm] = useState({ student_code: "", full_name: "", email: "", class_id: "", enrollment_date: meta.term.start_date });
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api("/api/students", {
        method: "POST",
        body: JSON.stringify({ ...form, email: form.email || null, class_id: Number(form.class_id) }),
      });
      onOpenChange(false);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the student.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Add a student</DialogTitle>
        <DialogDescription>Weekly results can be added from the profile or by CSV import.</DialogDescription>
        <form className="mt-4 grid gap-3" onSubmit={(event) => void submit(event)}>
          <input className="field" placeholder="Student ID" required value={form.student_code} onChange={(event) => setForm({ ...form, student_code: event.target.value })} />
          <input className="field" placeholder="Full name" required value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} />
          <input className="field" placeholder="Email (optional)" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          <select className="field" required value={form.class_id} onChange={(event) => setForm({ ...form, class_id: event.target.value })}>
            <option value="">Class</option>
            {meta.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <input className="field" type="date" required value={form.enrollment_date} onChange={(event) => setForm({ ...form, enrollment_date: event.target.value })} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit">Save student</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
