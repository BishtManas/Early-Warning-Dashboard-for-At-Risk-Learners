import { AnimatePresence, motion } from "framer-motion";
import { BookMarked, Pin, Search, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { ErrorBlock, LoadingBlock } from "@/components/layout/States";
import { NoteCard, NoteReader, subjectTone } from "@/components/notes/NoteParts";
import { useApiData } from "@/hooks/useApiData";
import { NOTES_READ_EVENT } from "@/hooks/useUnreadMessages";
import { api } from "@/services/api";
import { cn } from "@/lib/utils";
import type { Note, NoteList } from "@/types";

export function StudentNotes() {
  const { data, error, loading, reload, setData } = useApiData<NoteList>("/api/notes");
  const [subject, setSubject] = useState("");
  const [search, setSearch] = useState("");
  const [reading, setReading] = useState<Note | null>(null);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data?.items ?? []).filter(
      (note) =>
        (!subject || note.subject === subject) &&
        (!term || `${note.title} ${note.subject} ${note.body} ${note.file_name ?? ""}`.toLowerCase().includes(term)),
    );
  }, [data, subject, search]);

  if (loading && !data) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error || "No notes yet."} onRetry={reload} />;

  const pinned = visible.filter((note) => note.pinned);
  const rest = visible.filter((note) => !note.pinned);

  async function open(note: Note) {
    setReading(note);
    if (!note.is_new) return;
    setData((current) =>
      current
        ? { ...current, unread: Math.max(0, current.unread - 1), items: current.items.map((item) => (item.id === note.id ? { ...item, is_new: false } : item)) }
        : current,
    );
    await api(`/api/notes/${note.id}/read`, { method: "POST" }).catch(() => undefined);
    window.dispatchEvent(new Event(NOTES_READ_EVENT));
  }

  return (
    <div className="space-y-5">
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-6 text-white shadow-xl shadow-violet-900/10 sm:p-8"
      >
        <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="flex items-center gap-2 text-sm font-medium text-violet-100">
              <BookMarked className="h-4 w-4" /> Class notes
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">Notes from your teachers</h1>
            <p className="mt-2 max-w-lg text-sm leading-6 text-violet-50/90">Summaries, practice questions, and PDF handouts shared with your class. Open a note to read it, or to view the PDF.</p>
          </div>
          <div className="flex gap-3">
            <Stat label="Notes" value={data.items.length} />
            <Stat label="New for you" value={data.unread} highlight={data.unread > 0} />
          </div>
        </div>
      </motion.section>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {["", ...data.subjects].map((value) => {
            const active = subject === value;
            return (
              <button
                key={value || "all"}
                onClick={() => setSubject(value)}
                className={cn(
                  "relative shrink-0 rounded-full px-4 py-2 text-sm font-medium transition",
                  active ? "text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="subject-pill"
                    className={cn("absolute inset-0 rounded-full bg-gradient-to-r", value ? subjectTone(value).bar : "from-slate-800 to-slate-900")}
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <span className="relative">{value || "All subjects"}</span>
              </button>
            );
          })}
        </div>
        <div className="relative lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="field pl-9" placeholder="Search notes" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search notes" />
        </div>
      </div>

      {visible.length === 0 && (
        <div className="card grid place-items-center p-12 text-center">
          <Sparkles className="h-8 w-8 text-slate-300" />
          <p className="mt-3 font-medium">Nothing here yet</p>
          <p className="text-sm text-slate-500">When a teacher shares a note with your class, it appears here.</p>
        </div>
      )}

      {pinned.length > 0 && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            <Pin className="h-4 w-4 text-amber-500" /> Pinned
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence>
              {pinned.map((note, index) => (
                <NoteCard key={note.id} note={note} index={index} onOpen={() => void open(note)} />
              ))}
            </AnimatePresence>
          </div>
        </section>
      )}

      {rest.length > 0 && (
        <section>
          {pinned.length > 0 && <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">All notes</h2>}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence>
              {rest.map((note, index) => (
                <NoteCard key={note.id} note={note} index={index + pinned.length} onOpen={() => void open(note)} />
              ))}
            </AnimatePresence>
          </div>
        </section>
      )}

      <NoteReader note={reading} onClose={() => setReading(null)} />
    </div>
  );
}

function Stat({ label, value, highlight = false }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={cn("min-w-[96px] rounded-2xl px-4 py-3 ring-1 backdrop-blur", highlight ? "bg-white text-violet-700 ring-white" : "bg-white/10 ring-white/20")}>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className={cn("text-xs", highlight ? "text-violet-500" : "text-violet-100")}>{label}</p>
    </div>
  );
}
