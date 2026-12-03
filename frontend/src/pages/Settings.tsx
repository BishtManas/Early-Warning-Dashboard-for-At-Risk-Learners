import { useEffect, useState } from "react";
import { useShell } from "@/components/layout/AppShell";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/layout/States";
import { Button } from "@/components/ui/button";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/services/api";
import type { SettingsPayload } from "@/types";

export function Settings() {
  const { meta } = useShell();
  const result = useApiData<{ settings: SettingsPayload; disclaimer: string }>("/api/settings");
  const audit = useApiData<{ action: string; details: string; created_at: string | null }[]>(meta.user.role === "admin" ? "/api/audit" : null);
  const [form, setForm] = useState<SettingsPayload | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const admin = meta.user.role === "admin";

  useEffect(() => {
    if (result.data) setForm(structuredClone(result.data.settings));
  }, [result.data]);

  if (result.loading || !form) {
    if (result.error) return <ErrorBlock message={result.error} onRetry={result.reload} />;
    return <LoadingBlock />;
  }

  function updateBand(group: "attendance_bands" | "test_bands", index: number, key: "min_inclusive" | "points", value: number) {
    setForm((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      next[group][index][key] = value;
      return next;
    });
  }

  async function save() {
    if (!form) return;
    setError(null);
    setMessage(null);
    try {
      const response = await api<{ message: string }>("/api/settings", { method: "PUT", body: JSON.stringify(form) });
      setMessage(response.message);
      await result.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings.");
    }
  }

  return (
    <div>
      <PageHeader title="Settings" description="The bands below are the rules the score uses. Saving recalculates every week for every student." />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold">Attendance · up to 35</h2>
          <p className="mb-3 text-sm text-slate-500">A result uses the first band whose minimum it reaches.</p>
          {form.attendance_bands.map((band, index) => (
            <div key={index} className="mb-2 grid grid-cols-2 gap-2">
              <label className="text-xs text-slate-500">From %
                <input className="field" type="number" disabled={!admin} value={band.min_inclusive} onChange={(event) => updateBand("attendance_bands", index, "min_inclusive", Number(event.target.value))} />
              </label>
              <label className="text-xs text-slate-500">Points
                <input className="field" type="number" disabled={!admin} value={band.points} onChange={(event) => updateBand("attendance_bands", index, "points", Number(event.target.value))} />
              </label>
            </div>
          ))}
        </section>
        <section className="card p-5">
          <h2 className="font-semibold">Tests · up to 40</h2>
          <p className="mb-3 text-sm text-slate-500">Recent average, using the same week window.</p>
          {form.test_bands.map((band, index) => (
            <div key={index} className="mb-2 grid grid-cols-2 gap-2">
              <label className="text-xs text-slate-500">From score
                <input className="field" type="number" disabled={!admin} value={band.min_inclusive} onChange={(event) => updateBand("test_bands", index, "min_inclusive", Number(event.target.value))} />
              </label>
              <label className="text-xs text-slate-500">Points
                <input className="field" type="number" disabled={!admin} value={band.points} onChange={(event) => updateBand("test_bands", index, "points", Number(event.target.value))} />
              </label>
            </div>
          ))}
        </section>
        <section className="card p-5">
          <h2 className="font-semibold">Missed assignments · up to 25</h2>
          {form.missed_bands.map((band, index) => (
            <div key={index} className="mb-2 grid grid-cols-2 gap-2">
              <label className="text-xs text-slate-500">Up to % missed
                <input className="field" type="number" disabled={!admin} value={band.max_inclusive} onChange={(event) => setForm({ ...form, missed_bands: form.missed_bands.map((item, itemIndex) => itemIndex === index ? { ...item, max_inclusive: Number(event.target.value) } : item) })} />
              </label>
              <label className="text-xs text-slate-500">Points
                <input className="field" type="number" disabled={!admin} value={band.points} onChange={(event) => setForm({ ...form, missed_bands: form.missed_bands.map((item, itemIndex) => itemIndex === index ? { ...item, points: Number(event.target.value) } : item) })} />
              </label>
            </div>
          ))}
        </section>
        <section className="card space-y-3 p-5">
          <h2 className="font-semibold">Categories and alerts</h2>
          <label className="grid gap-1 text-sm">Low risk through
            <input className="field" type="number" disabled={!admin} value={form.category_bands[0].max_inclusive} onChange={(event) => setForm({ ...form, category_bands: form.category_bands.map((band, index) => index === 0 ? { ...band, max_inclusive: Number(event.target.value) } : band) })} />
          </label>
          <label className="grid gap-1 text-sm">Medium risk through
            <input className="field" type="number" disabled={!admin} value={form.category_bands[1].max_inclusive} onChange={(event) => setForm({ ...form, category_bands: form.category_bands.map((band, index) => index === 1 ? { ...band, max_inclusive: Number(event.target.value) } : band) })} />
          </label>
          <label className="grid gap-1 text-sm">Weeks in the recent window
            <input className="field" type="number" min={1} max={16} disabled={!admin} value={form.recent_window_weeks} onChange={(event) => setForm({ ...form, recent_window_weeks: Number(event.target.value) })} />
          </label>
          <label className="grid gap-1 text-sm">Points of change before a trend is called improving or declining
            <input className="field" type="number" disabled={!admin} value={form.trend_threshold} onChange={(event) => setForm({ ...form, trend_threshold: Number(event.target.value) })} />
          </label>
          <label className="grid gap-1 text-sm">Alert when the score rises by
            <input className="field" type="number" disabled={!admin} value={form.significant_risk_increase} onChange={(event) => setForm({ ...form, significant_risk_increase: Number(event.target.value) })} />
          </label>
          <label className="grid gap-1 text-sm">Alert when weekly attendance falls by
            <input className="field" type="number" disabled={!admin} value={form.significant_attendance_drop} onChange={(event) => setForm({ ...form, significant_attendance_drop: Number(event.target.value) })} />
          </label>
          <label className="grid gap-1 text-sm">Alert when a weekly test falls by
            <input className="field" type="number" disabled={!admin} value={form.significant_test_drop} onChange={(event) => setForm({ ...form, significant_test_drop: Number(event.target.value) })} />
          </label>
          <label className="grid gap-1 text-sm">Alert when weekly assignment completion falls by
            <input className="field" type="number" disabled={!admin} value={form.significant_assignment_drop} onChange={(event) => setForm({ ...form, significant_assignment_drop: Number(event.target.value) })} />
          </label>
        </section>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Button disabled={!admin} onClick={() => void save()}>{admin ? "Save and recalculate" : "View only"}</Button>
        {!admin && <p className="text-sm text-slate-500">Only an administrator can change the thresholds.</p>}
      </div>
      {message && <p className="mt-3 text-sm text-emerald-700">{message}</p>}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <section className="card mt-4 p-5">
        <h2 className="font-semibold">How to read the score</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">{result.data?.disclaimer}</p>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          The three parts are added. They are not averaged. A student can miss a lot of work and still sit in the low band if attendance and tests are strong, because missed work can contribute at most 25 points. That is why the profile shows each part, not only the total.
        </p>
      </section>
      {admin && audit.data && (
        <section className="card mt-4 p-5">
          <h2 className="font-semibold">Audit trail</h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            {audit.data.map((item, index) => (
              <li key={`${item.created_at}-${index}`}>
                <span className="text-slate-400">{item.created_at?.replace("T", " ").slice(0, 16)} · </span>
                {item.details}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
