import { motion } from "framer-motion";
import { CalendarClock, Clock, Plus, Users, Video } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useShell } from "@/components/layout/AppShell";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/layout/States";
import { SubjectChip } from "@/components/notes/NoteParts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/services/api";
import { cn } from "@/lib/utils";
import type { OnlineClassList, OnlineSession } from "@/types";

function localInputValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultStart() {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setMinutes(0, 0, 0);
  return localInputValue(date);
}

function when(iso: string) {
  return new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function OnlineClasses({ audience }: { audience: "staff" | "student" }) {
  const navigate = useNavigate();
  const list = useApiData<OnlineClassList>("/api/online-classes");
  const [composerOpen, setComposerOpen] = useState(false);
  const [editing, setEditing] = useState<OnlineSession | null>(null);
  const [people, setPeople] = useState<OnlineSession | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const roomFor = (id: number) => (audience === "staff" ? `/online/${id}` : `/student/online/${id}`);

  async function run(id: number, action: () => Promise<void>) {
    setBusy(id);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not work.");
    } finally {
      setBusy(null);
    }
  }

  if (list.loading && !list.data) return <LoadingBlock />;
  if (list.error || !list.data) return <ErrorBlock message={list.error || "No classes yet."} onRetry={list.reload} />;

  const live = list.data.items.filter((item) => item.status === "live");
  const upcoming = list.data.items.filter((item) => item.status === "scheduled");
  const past = list.data.items.filter((item) => item.status === "ended");

  return (
    <div>
      {audience === "staff" ? (
        <PageHeader title="Online classes" description="Schedule a class, start it when you are ready, and students in that section can join with their camera and microphone. Ending the class closes it for everyone.">
          <Button onClick={() => { setEditing(null); setComposerOpen(true); }} className="shadow-lg shadow-indigo-200">
            <Plus className="h-4 w-4" /> Schedule a class
          </Button>
        </PageHeader>
      ) : (
        <PageHeader title="Online classes" description="Join a live class from your teacher. You only see classes for your section. Your camera and microphone are used only inside the meeting." />
      )}

      {error && <div className="mb-4"><ErrorBlock message={error} /></div>}

      {live.length > 0 && (
        <section className="mb-6 space-y-3">
          {live.map((item) => (
            <motion.article key={item.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-600 to-teal-700 p-5 text-white shadow-xl shadow-emerald-900/10 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="flex items-center gap-2 text-sm font-medium text-emerald-50">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-70" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
                    </span>
                    Live now · {item.class_name}
                  </p>
                  <h2 className="mt-1 text-2xl font-semibold tracking-tight">{item.title}</h2>
                  <p className="mt-1 text-sm text-emerald-50/90">{item.subject} · {item.host_name} · {item.duration_minutes} min</p>
                  {item.description && <p className="mt-2 max-w-xl text-sm leading-6 text-white/80">{item.description}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button className="bg-white text-emerald-800 hover:bg-emerald-50" onClick={() => navigate(roomFor(item.id))} disabled={busy === item.id}>
                    <Video className="h-4 w-4" /> {audience === "staff" ? "Enter room" : "Join class"}
                  </Button>
                  {item.can_manage && (
                    <Button variant="danger" disabled={busy === item.id} onClick={() => void run(item.id, async () => { await api(`/api/online-classes/${item.id}/end`, { method: "POST" }); await list.reload(); })}>
                      End class
                    </Button>
                  )}
                  {audience === "staff" && (
                    <Button variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20" onClick={() => void run(item.id, async () => setPeople(await api<OnlineSession>(`/api/online-classes/${item.id}`)))}>
                      <Users className="h-4 w-4" /> {item.joined_count} joined
                    </Button>
                  )}
                </div>
              </div>
            </motion.article>
          ))}
        </section>
      )}

      {live.length === 0 && audience === "student" && (
        <div className="mb-6 rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-sm text-slate-500">No class is live right now. Upcoming classes are listed below.</div>
      )}

      <Section title="Upcoming" icon={CalendarClock}>
        {upcoming.length === 0 && <Empty text="Nothing scheduled." />}
        <div className="grid gap-3 md:grid-cols-2">
          {upcoming.map((item) => (
            <ClassCard key={item.id} item={item} busy={busy === item.id} onStart={item.can_manage ? () => void run(item.id, async () => { await api(`/api/online-classes/${item.id}/start`, { method: "POST" }); navigate(roomFor(item.id)); }) : undefined} onEdit={item.can_manage ? () => { setEditing(item); setComposerOpen(true); } : undefined} onCancel={item.can_manage ? () => void run(item.id, async () => { await api(`/api/online-classes/${item.id}/cancel`, { method: "POST" }); await list.reload(); }) : undefined} />
          ))}
        </div>
      </Section>

      <Section title="Past" icon={Clock}>
        {past.length === 0 && <Empty text="No finished classes yet." />}
        <div className="grid gap-3 md:grid-cols-2">
          {past.map((item) => (
            <ClassCard key={item.id} item={item} onPeople={audience === "staff" ? () => void run(item.id, async () => setPeople(await api<OnlineSession>(`/api/online-classes/${item.id}`))) : undefined} />
          ))}
        </div>
      </Section>

      {audience === "staff" && (
        <ScheduleDialog
          open={composerOpen}
          session={editing}
          onOpenChange={setComposerOpen}
          onSaved={async () => {
            setComposerOpen(false);
            await list.reload();
          }}
        />
      )}

      <Dialog open={people !== null} onOpenChange={(open) => !open && setPeople(null)}>
        <DialogContent>
          <DialogTitle>Who joined</DialogTitle>
          <DialogDescription>{people?.title}. This list is only for staff. It is a record of who entered the room, not a judgement of the student.</DialogDescription>
          <ul className="mt-4 grid gap-2">
            {(people?.attendees ?? []).length === 0 && <li className="text-sm text-slate-500">Nobody has joined yet.</li>}
            {people?.attendees?.map((person) => (
              <li key={person.user_id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <span className="font-medium text-slate-800">{person.full_name}</span>
                <span className="text-xs text-slate-500">{person.role === "student" ? "Student" : "Teacher"} · {when(person.joined_at)}</span>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: typeof Clock; children: ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
        <Icon className="h-4 w-4" /> {title}
      </h2>
      {children}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="mb-3 text-sm text-slate-500">{text}</p>;
}

function ClassCard({
  item,
  busy,
  onStart,
  onEdit,
  onCancel,
  onPeople,
}: {
  item: OnlineSession;
  busy?: boolean;
  onStart?: () => void;
  onEdit?: () => void;
  onCancel?: () => void;
  onPeople?: () => void;
}) {
  return (
    <article className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <SubjectChip subject={item.subject} />
        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", item.status === "ended" ? "bg-slate-100 text-slate-500" : "bg-indigo-50 text-indigo-700")}>
          {item.status === "ended" ? (item.you_joined ? "You joined" : "Ended") : `${item.duration_minutes} min`}
        </span>
      </div>
      <h3 className="mt-3 font-semibold text-slate-900">{item.title}</h3>
      <p className="mt-1 text-sm text-slate-500">{item.host_name} · {item.class_name}</p>
      <p className="mt-1 flex items-center gap-1 text-sm text-slate-600">
        <CalendarClock className="h-3.5 w-3.5" /> {when(item.starts_at)}
      </p>
      {item.description && <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">{item.description}</p>}
      {(onStart || onEdit || onCancel || onPeople) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {onStart && <Button onClick={onStart} disabled={busy}><Video className="h-4 w-4" /> Start class</Button>}
          {onPeople && <Button variant="outline" onClick={onPeople}><Users className="h-4 w-4" /> {item.joined_count} joined</Button>}
          {onEdit && <Button variant="outline" onClick={onEdit} disabled={busy}>Edit</Button>}
          {onCancel && <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>}
        </div>
      )}
    </article>
  );
}

function ScheduleDialog({
  open,
  session,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  session: OnlineSession | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => Promise<void>;
}) {
  const { meta } = useShell();
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [classId, setClassId] = useState("");
  const [starts, setStarts] = useState(defaultStart);
  const [duration, setDuration] = useState("45");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setTitle(session?.title ?? "");
    setSubject(session?.subject ?? "");
    setDescription(session?.description ?? "");
    setClassId(session ? (session.class_id ? String(session.class_id) : "") : String(meta.classes[0]?.id ?? ""));
    setStarts(session ? localInputValue(new Date(session.starts_at)) : defaultStart());
    setDuration(String(session?.duration_minutes ?? 45));
  }, [open, session, meta.classes]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const body = {
      title,
      subject,
      description,
      class_id: classId ? Number(classId) : null,
      starts_at: new Date(starts).toISOString(),
      duration_minutes: Number(duration),
    };
    try {
      await api(session ? `/api/online-classes/${session.id}` : "/api/online-classes", {
        method: session ? "PUT" : "POST",
        body: JSON.stringify(body),
      });
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the class.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(100%-2rem,640px)]">
        <DialogTitle>{session ? "Edit class" : "Schedule a class"}</DialogTitle>
        <DialogDescription>Students in the section you pick will see this class and can join once you start it.</DialogDescription>
        <form className="mt-5 grid gap-4" onSubmit={(event) => void submit(event)}>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Title
            <input className="field h-11" value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Trees revision" required />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Subject
              <input className="field" value={subject} maxLength={80} onChange={(event) => setSubject(event.target.value)} placeholder="e.g. Data Structures" required />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Share with
              <select className="field" value={classId} onChange={(event) => setClassId(event.target.value)}>
                <option value="">All classes</option>
                {meta.classes.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Starts
              <input className="field" type="datetime-local" value={starts} onChange={(event) => setStarts(event.target.value)} required />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Length
              <select className="field" value={duration} onChange={(event) => setDuration(event.target.value)}>
                {[30, 45, 60, 90].map((minutes) => (
                  <option key={minutes} value={minutes}>{minutes} minutes</option>
                ))}
              </select>
            </label>
          </div>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            What you will cover
            <textarea className="field-area min-h-[100px] font-normal" value={description} maxLength={2000} onChange={(event) => setDescription(event.target.value)} placeholder="Optional. A line about what students should bring or revise." />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving…" : session ? "Save changes" : "Schedule"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

