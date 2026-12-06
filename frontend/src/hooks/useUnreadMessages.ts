import { useEffect, useState } from "react";
import { api } from "@/services/api";

export const NOTES_READ_EVENT = "ewd:notes-read";

export function usePolledCount(path: string, intervalMs: number, refreshEvent?: string) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () =>
      api<{ count: number }>(path)
        .then((body) => alive && setCount(body.count))
        .catch(() => undefined);
    void load();
    const timer = window.setInterval(load, intervalMs);
    if (refreshEvent) window.addEventListener(refreshEvent, load);
    return () => {
      alive = false;
      window.clearInterval(timer);
      if (refreshEvent) window.removeEventListener(refreshEvent, load);
    };
  }, [path, intervalMs, refreshEvent]);
  return count;
}

export function useUnreadMessages(intervalMs = 8000) {
  return usePolledCount("/api/chat/unread", intervalMs);
}

export function useUnreadNotes(intervalMs = 15000) {
  return usePolledCount("/api/notes/unread", intervalMs, NOTES_READ_EVENT);
}

export function useLiveClasses(intervalMs = 15000) {
  return usePolledCount("/api/online-classes/live-count", intervalMs);
}
