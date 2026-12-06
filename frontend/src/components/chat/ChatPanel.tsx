import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, CheckCheck, MessageCircle, Search, SendHorizontal } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { Avatar } from "@/components/ui/avatar";
import { api } from "@/services/api";
import { cn, timeAgo } from "@/lib/utils";
import type { ChatContact, ChatMessage } from "@/types";

const CONTACT_POLL_MS = 5000;
const THREAD_POLL_MS = 2500;

type Accent = "indigo" | "teal";

const ACCENT: Record<Accent, { bubble: string; button: string; ring: string; soft: string; text: string }> = {
  indigo: {
    bubble: "bg-gradient-to-br from-indigo-600 to-violet-600 text-white",
    button: "bg-indigo-600 hover:bg-indigo-700",
    ring: "focus-within:border-indigo-400 focus-within:ring-indigo-100",
    soft: "bg-indigo-50",
    text: "text-indigo-700",
  },
  teal: {
    bubble: "bg-gradient-to-br from-teal-500 to-emerald-600 text-white",
    button: "bg-teal-600 hover:bg-teal-700",
    ring: "focus-within:border-teal-400 focus-within:ring-teal-100",
    soft: "bg-teal-50",
    text: "text-teal-700",
  },
};

function dayLabel(iso: string) {
  const day = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (day.toDateString() === today.toDateString()) return "Today";
  if (day.toDateString() === yesterday.toDateString()) return "Yesterday";
  return day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
}

export function ChatPanel({ accent = "indigo", emptyHint }: { accent?: Accent; emptyHint: string }) {
  const theme = ACCENT[accent];
  const [params, setParams] = useSearchParams();
  const activeId = Number(params.get("with")) || null;
  const [contacts, setContacts] = useState<ChatContact[] | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [filter, setFilter] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastId = useRef(0);

  const loadContacts = useCallback(async () => {
    try {
      setContacts(await api<ChatContact[]>("/api/chat/contacts"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load contacts.");
    }
  }, []);

  useEffect(() => {
    void loadContacts();
    const timer = window.setInterval(() => void loadContacts(), CONTACT_POLL_MS);
    return () => window.clearInterval(timer);
  }, [loadContacts]);

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    setMessages([]);
    lastId.current = 0;
    async function load(initial: boolean) {
      try {
        const path = initial ? `/api/chat/messages/${activeId}` : `/api/chat/messages/${activeId}?after=${lastId.current}`;
        const rows = await api<ChatMessage[]>(path);
        if (cancelled || rows.length === 0) return;
        lastId.current = rows[rows.length - 1].id;
        setMessages((current) => {
          const seen = new Set(current.map((item) => item.id));
          return initial ? rows : [...current, ...rows.filter((item) => !seen.has(item.id))];
        });
        if (!initial) void loadContacts();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load messages.");
      }
    }
    void load(true).then(() => void loadContacts());
    const timer = window.setInterval(() => void load(false), THREAD_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeId, loadContacts]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, activeId]);

  const active = contacts?.find((item) => item.id === activeId) ?? null;
  const visible = useMemo(
    () => (contacts ?? []).filter((item) => item.full_name.toLowerCase().includes(filter.trim().toLowerCase())),
    [contacts, filter],
  );

  async function send() {
    const body = draft.trim();
    if (!body || !activeId || sending) return;
    setSending(true);
    setError(null);
    try {
      const message = await api<ChatMessage>(`/api/chat/messages/${activeId}`, {
        method: "POST",
        body: JSON.stringify({ body }),
      });
      lastId.current = Math.max(lastId.current, message.id);
      setMessages((current) => [...current, message]);
      setDraft("");
      void loadContacts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Message not sent.");
    } finally {
      setSending(false);
    }
  }

  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  }

  function open(id: number | null) {
    const next = new URLSearchParams(params);
    if (id) next.set("with", String(id));
    else next.delete("with");
    setParams(next, { replace: true });
  }

  return (
    <div className="card flex h-[calc(100dvh-16rem)] min-h-[360px] overflow-hidden md:h-[calc(100dvh-12rem)] md:min-h-[480px]">
      <aside className={cn("flex w-full flex-col border-r border-slate-100 md:w-80", activeId && "hidden md:flex")}>
        <div className="border-b border-slate-100 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="field pl-9" placeholder="Search people" value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Search people" />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {contacts === null && <p className="p-4 text-sm text-slate-500">Loading…</p>}
          {contacts && visible.length === 0 && <p className="p-4 text-sm text-slate-500">No one to message yet.</p>}
          {visible.map((contact) => (
            <button
              key={contact.id}
              onClick={() => open(contact.id)}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-slate-50",
                contact.id === activeId && theme.soft,
              )}
            >
              <Avatar name={contact.full_name} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-slate-900">{contact.full_name}</span>
                  {contact.last_message && <span className="shrink-0 text-[11px] text-slate-400">{timeAgo(contact.last_message.created_at)}</span>}
                </span>
                <span className="flex items-center justify-between gap-2">
                  <span className={cn("truncate text-xs", contact.unread ? "font-medium text-slate-800" : "text-slate-500")}>
                    {contact.last_message ? `${contact.last_message.from_me ? "You: " : ""}${contact.last_message.body}` : contact.subtitle}
                  </span>
                  {contact.unread > 0 && (
                    <span className={cn("grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-[10px] font-semibold text-white", theme.button)}>
                      {contact.unread}
                    </span>
                  )}
                </span>
              </span>
            </button>
          ))}
        </div>
      </aside>

      <section className={cn("flex min-w-0 flex-1 flex-col", !activeId && "hidden md:flex")}>
        {!active ? (
          <div className="grid flex-1 place-items-center p-8 text-center">
            <div>
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className={cn("mx-auto grid h-16 w-16 place-items-center rounded-2xl", theme.soft, theme.text)}
              >
                <MessageCircle className="h-7 w-7" />
              </motion.div>
              <p className="mt-4 font-semibold text-slate-900">Pick a conversation</p>
              <p className="mt-1 max-w-xs text-sm text-slate-500">{emptyHint}</p>
            </div>
          </div>
        ) : (
          <>
            <header className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
              <button className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 md:hidden" onClick={() => open(null)} aria-label="Back to conversations">
                <ArrowLeft className="h-4 w-4" />
              </button>
              <Avatar name={active.full_name} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{active.full_name}</p>
                <p className="truncate text-xs text-slate-500">{active.subtitle}</p>
              </div>
            </header>
            <div className="flex-1 overflow-y-auto bg-[radial-gradient(circle_at_1px_1px,#e2e8f0_1px,transparent_0)] bg-[length:22px_22px] px-4 py-5">
              {messages.length === 0 && (
                <p className="mx-auto mt-10 max-w-xs rounded-xl bg-white/90 p-4 text-center text-sm text-slate-500 shadow-sm">
                  No messages yet. Say hello to {active.full_name.split(" ")[0]}.
                </p>
              )}
              <AnimatePresence initial={false}>
                {messages.map((message, index) => {
                  const previous = messages[index - 1];
                  const newDay = !previous || new Date(previous.created_at).toDateString() !== new Date(message.created_at).toDateString();
                  const grouped = previous && previous.from_me === message.from_me && !newDay;
                  return (
                    <div key={message.id}>
                      {newDay && (
                        <div className="my-4 flex justify-center">
                          <span className="rounded-full bg-white px-3 py-1 text-[11px] font-medium text-slate-500 shadow-sm">{dayLabel(message.created_at)}</span>
                        </div>
                      )}
                      <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className={cn("flex", message.from_me ? "justify-end" : "justify-start", grouped ? "mt-1" : "mt-3")}
                      >
                        <div
                          className={cn(
                            "max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-6 shadow-sm",
                            message.from_me ? cn(theme.bubble, "rounded-br-md") : "rounded-bl-md border border-slate-100 bg-white text-slate-800",
                          )}
                        >
                          <p className="whitespace-pre-wrap break-words">{message.body}</p>
                          <p className={cn("mt-1 flex items-center justify-end gap-1 text-[10px]", message.from_me ? "text-white/70" : "text-slate-400")}>
                            {new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            {message.from_me && <CheckCheck className={cn("h-3 w-3", message.read ? "text-white" : "text-white/50")} aria-label={message.read ? "Read" : "Sent"} />}
                          </p>
                        </div>
                      </motion.div>
                    </div>
                  );
                })}
              </AnimatePresence>
              <div ref={bottomRef} />
            </div>
            <footer className="border-t border-slate-100 p-3">
              {error && <p className="mb-2 text-xs text-red-600">{error}</p>}
              <div className={cn("flex items-end gap-2 rounded-2xl border border-slate-200 bg-white p-2 transition focus-within:ring-4", theme.ring)}>
                <textarea
                  className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none"
                  rows={1}
                  placeholder={`Message ${active.full_name.split(" ")[0]}…`}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={onKey}
                  maxLength={2000}
                  aria-label="Message"
                />
                <motion.button
                  whileTap={{ scale: 0.92 }}
                  className={cn("grid h-10 w-10 place-items-center rounded-xl text-white transition disabled:opacity-40", theme.button)}
                  onClick={() => void send()}
                  disabled={!draft.trim() || sending}
                  aria-label="Send message"
                >
                  <SendHorizontal className="h-4 w-4" />
                </motion.button>
              </div>
              <p className="mt-1.5 px-1 text-[11px] text-slate-400">Enter to send · Shift + Enter for a new line</p>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
