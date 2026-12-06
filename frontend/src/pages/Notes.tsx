import { AnimatePresence, motion } from "framer-motion";
import { FileText, NotebookPen, Paperclip, Pin, Plus, Search, SendHorizontal, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useShell } from "@/components/layout/AppShell";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/layout/States";
import { fileSize, NoteCard, NoteReader } from "@/components/notes/NoteParts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/services/api";
import { cn } from "@/lib/utils";
import type { Note, NoteList } from "@/types";

interface Draft {
  title: string;
  subject: string;
  body: string;
  class_id: string;
  pinned: boolean;
}

const EMPTY: Draft = { title: "", subject: "", body: "", class_id: "", pinned: false };

export function Notes() {
  const { meta } = useShell();
  const [classId, setClassId] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Note | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [reading, setReading] = useState<Note | null>(null);
  const [deleting, setDeleting] = useState<Note | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const params = new URLSearchParams();
  if (classId) params.set("class_id", classId);
  if (query) params.set("search", query);
  const list = useApiData<NoteList>(`/api/notes${params.toString() ? `?${params}` : ""}`);

  function openNew() {
    setEditing(null);
    setComposerOpen(true);
  }

  async function confirmDelete() {
    if (!deleting) return;
    await api(`/api/notes/${deleting.id}`, { method: "DELETE" });
    setDeleting(null);
    setToast("Note deleted.");
    await list.reload();
  }

  const items = list.data?.items ?? [];
  const mine = items.filter((item) => item.can_edit).length;

  return (
    <div>
      <PageHeader title="Notes" description="Share study notes as text or as a PDF. Students in the chosen class see them in their Notes page, with a New badge until they open them.">
        <Button onClick={openNew} className="shadow-lg shadow-indigo-200">
          <Plus className="h-4 w-4" /> New note
        </Button>
      </PageHeader>

      <motion.button
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        onClick={openNew}
        className="mb-5 flex w-full items-center gap-4 rounded-2xl border border-dashed border-indigo-200 bg-gradient-to-r from-indigo-50/80 via-white to-violet-50/80 p-5 text-left transition hover:border-indigo-400 hover:shadow-md"
      >
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-200">
          <NotebookPen className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-slate-900">Write a note or upload a PDF</span>
          <span className="block text-sm text-slate-500">Lecture summaries, practice questions, exam tips, or a handout saved as a PDF.</span>
        </span>
        <span className="hidden rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white sm:block">Start writing</span>
      </motion.button>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="field pl-9" placeholder="Search notes" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search notes" />
          </div>
          <select className="field sm:w-64" value={classId} onChange={(event) => setClassId(event.target.value)} aria-label="Filter by class">
            <option value="">All classes</option>
            {meta.classes.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </div>
        <p className="text-sm text-slate-500">
          {items.length} notes · {mine} written by you
        </p>
      </div>

      {list.loading && !list.data && <LoadingBlock />}
      {list.error && <ErrorBlock message={list.error} onRetry={list.reload} />}
      {list.data && items.length === 0 && (
        <div className="card grid place-items-center p-12 text-center">
          <NotebookPen className="h-8 w-8 text-slate-300" />
          <p className="mt-3 font-medium">No notes match</p>
          <p className="text-sm text-slate-500">Try another search, or write the first note for this class.</p>
        </div>
      )}
      <motion.div layout className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AnimatePresence>
          {items.map((note, index) => (
            <NoteCard
              key={note.id}
              note={note}
              index={index}
              showAudience
              onOpen={() => setReading(note)}
              onEdit={() => {
                setEditing(note);
                setComposerOpen(true);
              }}
              onDelete={() => setDeleting(note)}
            />
          ))}
        </AnimatePresence>
      </motion.div>

      <NoteEditor
        open={composerOpen}
        note={editing}
        subjects={list.data?.subjects ?? []}
        onOpenChange={setComposerOpen}
        onSaved={async (message) => {
          setComposerOpen(false);
          setToast(message);
          await list.reload();
        }}
      />
      <NoteReader note={reading} onClose={() => setReading(null)} />

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogTitle>Delete this note?</DialogTitle>
          <DialogDescription>“{deleting?.title}” will disappear for every student who can see it. This cannot be undone.</DialogDescription>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>Keep it</Button>
            <Button variant="danger" onClick={() => void confirmDelete()}>Delete note</Button>
          </div>
        </DialogContent>
      </Dialog>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-navy px-5 py-2.5 text-sm font-medium text-white shadow-2xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NoteEditor({
  open,
  note,
  subjects,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  note: Note | null;
  subjects: string[];
  onOpenChange: (open: boolean) => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const { meta } = useShell();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [dropExisting, setDropExisting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setFile(null);
    setDropExisting(false);
    setDraft(
      note
        ? { title: note.title, subject: note.subject, body: note.body, class_id: note.class_id ? String(note.class_id) : "", pinned: note.pinned }
        : { ...EMPTY, class_id: String(meta.classes[0]?.id ?? "") },
    );
  }, [open, note, meta.classes]);

  const keepingExisting = Boolean(note?.has_file) && !dropExisting && !file;

  function chooseFile(picked: File | undefined) {
    if (!picked) return;
    const looksLikePdf = picked.type === "application/pdf" || picked.name.toLowerCase().endsWith(".pdf");
    if (!looksLikePdf) {
      setError("Please choose a PDF file.");
      return;
    }
    if (picked.size > 10 * 1024 * 1024) {
      setError("That PDF is larger than 10 MB. Please choose a smaller file.");
      return;
    }
    setError(null);
    setFile(picked);
    setDropExisting(false);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.body.trim() && !file && !keepingExisting) {
      setError("Write the note, or attach a PDF.");
      return;
    }
    setSaving(true);
    setError(null);
    const form = new FormData();
    form.set("title", draft.title);
    form.set("subject", draft.subject);
    form.set("body", draft.body);
    form.set("pinned", draft.pinned ? "true" : "false");
    if (draft.class_id) form.set("class_id", draft.class_id);
    if (file) form.set("file", file);
    if (note && dropExisting && !file) form.set("remove_file", "true");
    try {
      await api(note ? `/api/notes/${note.id}` : "/api/notes", { method: note ? "PUT" : "POST", body: form });
      await onSaved(note ? "Note updated." : "Note shared with students.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the note.");
    } finally {
      setSaving(false);
    }
  }

  const audience = draft.class_id ? meta.classes.find((item) => String(item.id) === draft.class_id)?.name : "every class";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(100%-2rem,680px)]">
        <DialogTitle>{note ? "Edit note" : "New note"}</DialogTitle>
        <DialogDescription>Students in {audience} will see this note. You can write it here, attach a PDF, or do both.</DialogDescription>
        <form className="mt-5 grid gap-4" onSubmit={(event) => void submit(event)}>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Title
            <input className="field h-11 text-base" value={draft.title} maxLength={160} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="e.g. Unit 5 summary: Graphs" required />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Subject
              <input className="field" list="note-subjects" value={draft.subject} maxLength={80} onChange={(event) => setDraft({ ...draft, subject: event.target.value })} placeholder="e.g. Data Structures" required />
              <datalist id="note-subjects">
                {subjects.map((subject) => (
                  <option key={subject} value={subject} />
                ))}
              </datalist>
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Share with
              <select className="field" value={draft.class_id} onChange={(event) => setDraft({ ...draft, class_id: event.target.value })}>
                <option value="">All classes</option>
                {meta.classes.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Note
            <textarea
              className="field-area min-h-[180px] font-normal leading-6"
              value={draft.body}
              maxLength={20000}
              onChange={(event) => setDraft({ ...draft, body: event.target.value })}
              placeholder={"Key points from today's class…\n\nLeave this blank if the PDF is the whole note."}
            />
            <span className="text-right text-[11px] font-normal text-slate-400">{draft.body.length.toLocaleString()} / 20,000</span>
          </label>
          <div className="grid gap-2">
            <span className="text-sm font-medium text-slate-700">PDF</span>
            {file && (
              <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm">
                <FileText className="h-4 w-4 shrink-0 text-rose-600" />
                <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{file.name}</span>
                <span className="text-xs text-slate-500">{fileSize(file.size)}</span>
                <button type="button" onClick={() => setFile(null)} className="rounded-md p-1 text-slate-500 hover:bg-white" aria-label="Remove selected PDF">
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            {!file && keepingExisting && note?.file_name && (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm">
                <FileText className="h-4 w-4 shrink-0 text-rose-600" />
                <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{note.file_name}</span>
                {note.file_size != null && <span className="text-xs text-slate-500">{fileSize(note.file_size)}</span>}
                <button type="button" onClick={() => setDropExisting(true)} className="text-xs font-medium text-rose-600 hover:underline">
                  Remove
                </button>
              </div>
            )}
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 px-3 py-3 text-sm text-slate-600 transition hover:border-indigo-400 hover:bg-indigo-50/40">
              <Paperclip className="h-4 w-4 text-indigo-500" />
              <span>{file || keepingExisting ? "Replace PDF" : "Upload a PDF"}</span>
              <span className="ml-auto text-xs text-slate-400">PDF only, up to 10 MB</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                onChange={(event) => {
                  chooseFile(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </label>
            {!file && !keepingExisting && note?.has_file && dropExisting && (
              <p className="text-xs text-slate-500">The current PDF will be removed when you save. You can upload a new one instead.</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setDraft({ ...draft, pinned: !draft.pinned })}
            className={cn("flex items-center gap-3 rounded-xl border p-3 text-left text-sm transition", draft.pinned ? "border-amber-300 bg-amber-50" : "border-slate-200 hover:bg-slate-50")}
            aria-pressed={draft.pinned}
          >
            <Pin className={cn("h-4 w-4", draft.pinned ? "fill-amber-400 text-amber-500" : "text-slate-400")} />
            <span>
              <span className="block font-medium text-slate-900">Pin to the top</span>
              <span className="text-xs text-slate-500">Use for exam dates and anything students must not miss.</span>
            </span>
          </button>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>
              <SendHorizontal className="h-4 w-4" /> {saving ? "Saving…" : note ? "Save changes" : "Share note"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
