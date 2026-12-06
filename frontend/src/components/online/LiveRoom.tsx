import { ArrowLeft, PhoneOff, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ErrorBlock, LoadingBlock } from "@/components/layout/States";
import { Button } from "@/components/ui/button";
import { api } from "@/services/api";
import type { OnlineTicket } from "@/types";

interface JitsiMeet {
  dispose: () => void;
  addListener: (event: string, listener: () => void) => void;
}

declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (domain: string, options: Record<string, unknown>) => JitsiMeet;
  }
}

function loadJitsi(domain: string) {
  if (window.JitsiMeetExternalAPI) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://${domain}/external_api.js`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("The video room could not be loaded. Check your internet connection and try again."));
    document.body.appendChild(script);
  });
}

export function LiveRoom({ backTo }: { backTo: string }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const holder = useRef<HTMLDivElement>(null);
  const [ticket, setTicket] = useState<OnlineTicket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);

  useEffect(() => {
    let meet: JitsiMeet | null = null;
    let cancelled = false;
    const holderNode = holder.current;

    async function open() {
      const joined = await api<OnlineTicket>(`/api/online-classes/${id}/join`, { method: "POST" });
      if (cancelled) return;
      setTicket(joined);
      await loadJitsi(joined.domain);
      if (cancelled || !holder.current || !window.JitsiMeetExternalAPI) return;
      meet = new window.JitsiMeetExternalAPI(joined.domain, {
        roomName: joined.room,
        parentNode: holder.current,
        width: "100%",
        height: "100%",
        userInfo: { displayName: joined.display_name },
        configOverwrite: {
          prejoinPageEnabled: false,
          prejoinConfig: { enabled: false },
          disableDeepLinking: true,
          startWithVideoMuted: true,
          startWithAudioMuted: joined.session.can_manage === false,
          disableInviteFunctions: true,
          toolbarButtons: ["microphone", "camera", "desktop", "chat", "raisehand", "tileview", "fullscreen", "hangup", "settings", "select-background"],
        },
        interfaceConfigOverwrite: {
          SHOW_JITSI_WATERMARK: false,
          SHOW_WATERMARK_FOR_GUESTS: false,
          MOBILE_APP_PROMO: false,
        },
      });
      meet.addListener("readyToClose", () => navigate(backTo));
    }

    open().catch((err: unknown) => {
      if (!cancelled) setError(err instanceof Error ? err.message : "Could not join this class.");
    });

    return () => {
      cancelled = true;
      meet?.dispose();
      if (holderNode) holderNode.replaceChildren();
    };
  }, [id, backTo, navigate]);

  async function endClass() {
    setEnding(true);
    try {
      await api(`/api/online-classes/${id}/end`, { method: "POST" });
      navigate(backTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not end the class.");
      setEnding(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link to={backTo} className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800">
            <ArrowLeft className="h-4 w-4" /> Back to classes
          </Link>
          <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight">{ticket?.session.title ?? "Online class"}</h1>
          {ticket && (
            <p className="text-sm text-slate-500">
              {ticket.session.subject} · {ticket.session.class_name} · {ticket.session.host_name}
            </p>
          )}
        </div>
        {ticket?.session.can_manage && (
          <Button variant="danger" onClick={() => void endClass()} disabled={ending}>
            <PhoneOff className="h-4 w-4" /> {ending ? "Ending…" : "End class for everyone"}
          </Button>
        )}
      </div>
      {error && <ErrorBlock message={error} />}
      {!ticket && !error && <LoadingBlock />}
      <div ref={holder} className="h-[calc(100dvh-15rem)] min-h-[280px] overflow-hidden rounded-2xl bg-slate-950 shadow-xl md:h-[calc(100dvh-12rem)] md:min-h-[480px]" />
      <p className="flex items-center gap-2 text-xs text-slate-500">
        <Video className="h-3.5 w-3.5" />
        Video and chat stay inside this meeting. Leaving the page does not end the class. Only the teacher can end it for everyone.
      </p>
    </div>
  );
}
