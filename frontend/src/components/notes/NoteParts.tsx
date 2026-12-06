import { motion } from "framer-motion";
import { BookOpen, Download, FileText, Pencil, Pin, Trash2, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { getToken } from "@/lib/session";
import { cn, download, timeAgo } from "@/lib/utils";
import type { Note } from "@/types";

const SUBJECT_TONES = [
  { chip: "bg-indigo-50 text-indigo-700 ring-indigo-200", bar: "from-indigo-500 to-violet-500" },
  { chip: "bg-teal-50 text-teal-700 ring-teal-200", bar: "from-teal-500 to-emerald-500" },
  { chip: "bg-amber-50 text-amber-800 ring-amber-200", bar: "from-amber-400 to-orange-500" },
  { chip: "bg-rose-50 text-rose-700 ring-rose-200", bar: "from-rose-500 to-pink-500" },
  { chip: "bg-sky-50 text-sky-700 ring-sky-200", bar: "from-sky-500 to-cyan-500" },
  { chip: "bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200", bar: "from-fuchsia-500 to-purple-500" },
];

export function subjectTone(subject: string) {
  let total = 0;
  for (const char of subject) total = (total * 31 + char.charCodeAt(0)) >>> 0;
  return SUBJECT_TONES[total % SUBJECT_TONES.length];
}

export function SubjectChip({ subject, className }: { subject: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1", subjectTone(subject).chip, className)}>
      <BookOpen className="h-3 w-3" />
      {subject}
    </span>
  );
}

function preview(note: Note) {
  const text = note.body.replace(/\s+/g, " ").trim();
  if (text) return text;
  return note.file_name ? `PDF: ${note.file_name}` : "";
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function NoteCard({
  note,
  index,
  onOpen,
  onEdit,
  onDelete,
  showAudience = false,
}: {
  note: Note;
  index: number;
  onOpen: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  showAudience?: boolean;
}) {
  const tone = subjectTone(note.subject);
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ delay: Math.min(index * 0.04, 0.3), duration: 0.3 }}
      whileHover={{ y: -4 }}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card transition-shadow hover:shadow-xl"
    >
      <div className={cn("h-1.5 bg-gradient-to-r", tone.bar)} />
      <button onClick={onOpen} className="flex flex-1 flex-col p-5 text-left">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <SubjectChip subject={note.subject} />
            {note.has_file && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200">
                <FileText className="h-3 w-3" /> PDF
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {note.is_new && (
              <span className="relative flex items-center gap-1 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                <span className="absolute inset-0 animate-ping rounded-full bg-rose-400 opacity-40" />
                <span className="relative">New</span>
              </span>
            )}
            {note.pinned && <Pin className="h-4 w-4 fill-amber-400 text-amber-500" aria-label="Pinned" />}
          </div>
        </div>
        <h3 className="mt-3 line-clamp-2 text-base font-semibold leading-snug text-slate-900 group-hover:text-indigo-700">{note.title}</h3>
        <p className="mt-2 line-clamp-3 flex-1 text-sm leading-6 text-slate-600">{preview(note)}</p>
        <div className="mt-4 flex items-center gap-2">
          <Avatar name={note.author_name} size="sm" />
          <div className="min-w-0 text-xs">
            <p className="truncate font-medium text-slate-800">{note.author_name}</p>
            <p className="text-slate-500">{timeAgo(note.created_at)}</p>
          </div>
          {showAudience && (
            <span className="ml-auto inline-flex max-w-[45%] items-center gap-1 truncate rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
              <Users className="h-3 w-3 shrink-0" />
              <span className="truncate">{note.class_name}</span>
            </span>
          )}
        </div>
      </button>
      {note.can_edit && (onEdit || onDelete) && (
        <div className="absolute right-3 top-12 flex gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
          {onEdit && (
            <button onClick={onEdit} className="rounded-lg bg-white/90 p-1.5 text-slate-500 shadow-sm ring-1 ring-slate-200 hover:text-indigo-700" aria-label={`Edit ${note.title}`}>
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {onDelete && (
            <button onClick={onDelete} className="rounded-lg bg-white/90 p-1.5 text-slate-500 shadow-sm ring-1 ring-slate-200 hover:text-rose-600" aria-label={`Delete ${note.title}`}>
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </motion.article>
  );
}

export function NoteReader({ note, onClose }: { note: Note | null; onClose: () => void }) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    if (!note?.has_file) {
      setPdfUrl(null);
      setPdfError(null);
      return;
    }
    let cancelled = false;
    let url = "";
    setPdfUrl(null);
    setPdfError(null);
    const token = getToken();
    fetch(`/api/notes/${note.id}/file`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(async (response) => {
        if (!response.ok) throw new Error("The PDF could not be opened.");
        url = URL.createObjectURL(await response.blob());
        if (!cancelled) setPdfUrl(url);
      })
      .catch((err: unknown) => {
        if (!cancelled) setPdfError(err instanceof Error ? err.message : "The PDF could not be opened.");
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [note]);

  return (
    <Dialog open={note !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={cn("p-0", note?.has_file ? "w-[min(100%-2rem,920px)]" : "w-[min(100%-2rem,720px)]")}>
        {note && (
          <>
            <div className={cn("h-2 rounded-t-2xl bg-gradient-to-r", subjectTone(note.subject).bar)} />
            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <SubjectChip subject={note.subject} />
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-600">
                  <Users className="h-3 w-3" /> {note.class_name}
                </span>
                {note.pinned && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                    <Pin className="h-3 w-3" /> Pinned
                  </span>
                )}
                {note.has_file && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                    <FileText className="h-3 w-3" /> PDF
                  </span>
                )}
              </div>
              <DialogTitle className="mt-4 pr-6 text-2xl tracking-tight">{note.title}</DialogTitle>
              <DialogDescription className="mt-3 flex items-center gap-2">
                <Avatar name={note.author_name} size="sm" />
                <span>
                  <span className="font-medium text-slate-800">{note.author_name}</span> ·{" "}
                  {new Date(note.created_at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "long" })}
                  {note.updated_at.slice(0, 16) !== note.created_at.slice(0, 16) && " · edited"}
                </span>
              </DialogDescription>
              {note.body.trim() && (
                <div className="mt-6 whitespace-pre-wrap rounded-2xl bg-slate-50 p-5 text-[15px] leading-7 text-slate-800">{note.body}</div>
              )}
              {note.has_file && (
                <div className="mt-5">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p className="min-w-0 truncate text-sm text-slate-600">
                      <span className="font-medium text-slate-800">{note.file_name}</span>
                      {note.file_size != null && <span> · {fileSize(note.file_size)}</span>}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void download(`/api/notes/${note.id}/file`, note.file_name || "note.pdf")}
                    >
                      <Download className="h-4 w-4" /> Download
                    </Button>
                  </div>
                  {pdfError && <p className="text-sm text-red-600">{pdfError}</p>}
                  {!pdfUrl && !pdfError && <p className="text-sm text-slate-500">Opening the PDF…</p>}
                  {pdfUrl && <iframe title={note.file_name || "Note PDF"} src={pdfUrl} className="h-[62vh] w-full rounded-2xl border border-slate-200 bg-slate-50" />}
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
