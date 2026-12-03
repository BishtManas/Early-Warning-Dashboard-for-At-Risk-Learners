import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/services/api";
import type { StudentRow } from "@/types";

const TYPES = [
  ["mentor_conversation", "Mentor conversation"],
  ["extra_classes", "Extra classes"],
  ["assignment_support", "Assignment support"],
  ["guardian_meeting", "Parent or guardian meeting"],
  ["academic_counseling", "Academic counseling"],
  ["study_plan", "Study plan recommendation"],
  ["other", "Other"],
];

export function InterventionDialog({
  open,
  onOpenChange,
  studentId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studentId?: number;
  onSaved: () => void;
}) {
  const { user } = useAuth();
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [form, setForm] = useState({
    student_id: studentId ? String(studentId) : "",
    intervention_type: "mentor_conversation",
    intervention_date: new Date().toISOString().slice(0, 10),
    description: "",
    mentor_name: user?.full_name ?? "",
    expected_improvement: "",
    follow_up_date: "",
    status: "planned",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm((current) => ({ ...current, student_id: studentId ? String(studentId) : current.student_id, mentor_name: user?.full_name ?? current.mentor_name }));
    if (!studentId) {
      api<{ items: StudentRow[] }>("/api/students?page_size=100").then((body) => setStudents(body.items)).catch(() => setStudents([]));
    }
  }, [open, studentId, user?.full_name]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api("/api/interventions", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          student_id: Number(form.student_id),
          follow_up_date: form.follow_up_date || null,
        }),
      });
      onOpenChange(false);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Record support</DialogTitle>
        <DialogDescription>This is a staff note about help offered. It does not by itself change the risk score.</DialogDescription>
        <form className="mt-4 grid gap-3" onSubmit={(event) => void submit(event)}>
          {!studentId && (
            <label className="grid gap-1 text-sm">
              Student
              <select className="field" required value={form.student_id} onChange={(event) => setForm({ ...form, student_id: event.target.value })}>
                <option value="">Choose a student</option>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.full_name} · {student.student_code}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="grid gap-1 text-sm">
            Type
            <select className="field" value={form.intervention_type} onChange={(event) => setForm({ ...form, intervention_type: event.target.value })}>
              {TYPES.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              Date
              <input className="field" type="date" required value={form.intervention_date} onChange={(event) => setForm({ ...form, intervention_date: event.target.value })} />
            </label>
            <label className="grid gap-1 text-sm">
              Follow-up
              <input className="field" type="date" value={form.follow_up_date} onChange={(event) => setForm({ ...form, follow_up_date: event.target.value })} />
            </label>
          </div>
          <label className="grid gap-1 text-sm">
            Mentor
            <input className="field" required value={form.mentor_name} onChange={(event) => setForm({ ...form, mentor_name: event.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            What was agreed
            <textarea className="field-area" required value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            What improvement you hope to see
            <textarea className="field-area" required value={form.expected_improvement} onChange={(event) => setForm({ ...form, expected_improvement: event.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            Status
            <select className="field" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
              <option value="planned">Planned</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
            </select>
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save intervention"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
