import { useState } from "react";
import { Link } from "react-router-dom";
import { ComparisonChart } from "@/components/charts/Charts";
import { InterventionDialog } from "@/components/interventions/InterventionDialog";
import { useShell } from "@/components/layout/AppShell";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/layout/States";
import { Button } from "@/components/ui/button";
import { useApiData } from "@/hooks/useApiData";
import { titleCase } from "@/lib/utils";
import { api } from "@/services/api";
import type { Intervention } from "@/types";

export function Interventions() {
  const { meta } = useShell();
  const [status, setStatus] = useState("");
  const [classId, setClassId] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (classId) params.set("class_id", classId);
  if (search.trim()) params.set("search", search.trim());
  const result = useApiData<{ items: Intervention[] }>(`/api/interventions?${params.toString()}`);

  if (result.loading && !result.data) return <LoadingBlock />;
  if (result.error || !result.data) return <ErrorBlock message={result.error || "Could not load interventions."} onRetry={result.reload} />;
  const focus = result.data.items.find((item) => item.id === selected) ?? result.data.items[0];

  async function setStatusFor(item: Intervention, next: string) {
    await api(`/api/interventions/${item.id}`, { method: "PUT", body: JSON.stringify({ status: next }) });
    await result.reload();
  }

  return (
    <div>
      <PageHeader title="Interventions" description="Record the help offered. Later weeks are compared with the week of the intervention. A change is an observation, not proof of cause.">
        <Button onClick={() => setOpen(true)}>Record intervention</Button>
      </PageHeader>
      <div className="mb-4 grid gap-3 md:grid-cols-3">
        <input className="field" placeholder="Search student" value={search} onChange={(event) => setSearch(event.target.value)} />
        <select className="field" value={classId} onChange={(event) => setClassId(event.target.value)}>
          <option value="">All classes</option>
          {meta.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select className="field" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          <option value="planned">Planned</option>
          <option value="in_progress">In progress</option>
          <option value="completed">Completed</option>
        </select>
      </div>
      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-2">
          {result.data.items.map((item) => (
            <button key={item.id} className={`card w-full p-4 text-left ${focus?.id === item.id ? "ring-2 ring-indigo-200" : ""}`} onClick={() => setSelected(item.id)}>
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">{item.student_name}</p>
                <span className="text-xs text-slate-500">{titleCase(item.status)}</span>
              </div>
              <p className="text-sm text-slate-600">{item.intervention_label} · {item.intervention_date}</p>
              <p className="mt-1 text-xs text-slate-500">{item.evaluation.message}</p>
            </button>
          ))}
          {result.data.items.length === 0 && <div className="card p-6 text-sm text-slate-500">No interventions match.</div>}
        </div>
        {focus && (
          <article className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">{focus.student_name}</h2>
                <p className="text-sm text-slate-500">{focus.student_code} · {focus.class_name}</p>
              </div>
              <Link className="text-sm font-medium text-indigo-700" to={`/students/${focus.student_id}`}>Profile</Link>
            </div>
            <p className="mt-3 text-sm font-medium">{focus.intervention_label}</p>
            <p className="mt-1 text-sm leading-6 text-slate-700">{focus.description}</p>
            <p className="mt-2 text-sm text-slate-500">Mentor: {focus.mentor_name}. Follow-up: {focus.follow_up_date || "not set"}.</p>
            <p className="mt-2 text-sm text-slate-500">Hoped for: {focus.expected_improvement}</p>
            <label className="mt-4 grid gap-1 text-sm">
              Status
              <select className="field" value={focus.status} onChange={(event) => void setStatusFor(focus, event.target.value)}>
                <option value="planned">Planned</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
              </select>
            </label>
            <h3 className="mt-5 font-medium">{focus.evaluation.message}</h3>
            {focus.evaluation.evaluable && focus.evaluation.before && focus.evaluation.after && focus.evaluation.deltas ? (
              <>
                <ComparisonChart before={focus.evaluation.before} after={focus.evaluation.after} />
                <ul className="grid gap-1 text-sm text-slate-600">
                  <li>Attendance change: {focus.evaluation.deltas.attendance}</li>
                  <li>Assignment completion change: {focus.evaluation.deltas.assignment_completion}</li>
                  <li>Test average change: {focus.evaluation.deltas.test_average}</li>
                  <li>Risk score change: {focus.evaluation.deltas.risk_score}</li>
                </ul>
              </>
            ) : null}
            <p className="mt-3 text-xs leading-5 text-slate-500">{focus.evaluation.caveat}</p>
            {focus.followups.length > 0 && (
              <div className="mt-4 space-y-2">
                {focus.followups.map((note) => (
                  <p key={note.id} className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">{note.followup_date}: {note.notes}</p>
                ))}
              </div>
            )}
            <FollowupForm id={focus.id} onSaved={result.reload} />
          </article>
        )}
      </div>
      <InterventionDialog open={open} onOpenChange={setOpen} onSaved={result.reload} />
    </div>
  );
}

function FollowupForm({ id, onSaved }: { id: number; onSaved: () => void }) {
  const [notes, setNotes] = useState("");
  async function save() {
    if (!notes.trim()) return;
    await api(`/api/interventions/${id}`, { method: "PUT", body: JSON.stringify({ outcome_notes: notes }) });
    setNotes("");
    onSaved();
  }
  return (
    <div className="mt-4 grid gap-2">
      <textarea className="field-area" placeholder="Add a follow-up note" value={notes} onChange={(event) => setNotes(event.target.value)} />
      <Button variant="outline" type="button" onClick={() => void save()}>Save note</Button>
    </div>
  );
}
