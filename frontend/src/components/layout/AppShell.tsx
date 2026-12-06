import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  CalendarCheck2,
  ChevronsLeft,
  ChevronsRight,
  Database,
  FileBarChart,
  HeartHandshake,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  NotebookPen,
  Search,
  Video,
  Settings,
  ShieldAlert,
  Users,
} from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { api } from "@/services/api";
import { useAuth } from "@/hooks/useAuth";
import { useLiveClasses, useUnreadMessages } from "@/hooks/useUnreadMessages";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { RiskBadge } from "@/components/students/RiskBadge";
import type { Meta, NotificationItem, StudentRow } from "@/types";

interface ShellValue {
  meta: Meta;
  reload: () => Promise<void>;
}

const ShellContext = createContext<ShellValue | null>(null);

export function useShell() {
  const value = useContext(ShellContext);
  if (!value) throw new Error("useShell must be used inside the dashboard layout");
  return value;
}

const NAV_GROUPS = [
  {
    label: "Today",
    items: [
      { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
      { to: "/attendance", label: "Mark attendance", icon: CalendarCheck2, end: false },
      { to: "/messages", label: "Messages", icon: MessageCircle, end: false },
      { to: "/notes", label: "Notes", icon: NotebookPen, end: false },
      { to: "/online", label: "Online class", icon: Video, end: false },
    ],
  },
  {
    label: "Students",
    items: [
      { to: "/students", label: "Students", icon: Users, end: false },
      { to: "/risk", label: "Risk Analysis", icon: ShieldAlert, end: false },
      { to: "/interventions", label: "Interventions", icon: HeartHandshake, end: false },
      { to: "/replay", label: "Early-Warning Timeline", icon: History, end: false },
    ],
  },
  {
    label: "Insights",
    items: [
      { to: "/reports", label: "Reports & Analytics", icon: FileBarChart, end: false },
      { to: "/data", label: "Data Management", icon: Database, end: false },
      { to: "/settings", label: "Settings", icon: Settings, end: false },
    ],
  },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const unreadMessages = useUnreadMessages();
  const liveClasses = useLiveClasses();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(localStorage.getItem("ewd_sidebar") === "1");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notes, setNotes] = useState<NotificationItem[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<StudentRow[]>([]);

  async function reload() {
    const next = await api<Meta>("/api/meta");
    setMeta(next);
  }

  useEffect(() => {
    reload().catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    localStorage.setItem("ewd_sidebar", collapsed ? "1" : "0");
  }, [collapsed]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    const handle = window.setTimeout(() => {
      api<{ items: StudentRow[] }>(`/api/students?search=${encodeURIComponent(query.trim())}&page_size=6`)
        .then((body) => setResults(body.items))
        .catch(() => setResults([]));
    }, 250);
    return () => window.clearTimeout(handle);
  }, [query]);

  async function openBell() {
    setBellOpen((open) => !open);
    setMenuOpen(false);
    const body = await api<{ items: NotificationItem[] }>("/api/notifications");
    setNotes(body.items);
  }

  async function readNote(note: NotificationItem) {
    await api(`/api/notifications/${note.id}/read`, { method: "POST" });
    await reload();
    setBellOpen(false);
    if (note.student_id) navigate(`/students/${note.student_id}`);
  }

  const value = useMemo(() => (meta ? { meta, reload } : null), [meta]);

  if (error) {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="card max-w-md p-6">
          <p className="font-medium">The dashboard could not reach the server.</p>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
        </div>
      </div>
    );
  }
  if (!meta || !value) {
    return <div className="grid min-h-screen place-items-center text-sm text-slate-500">Loading workspace…</div>;
  }

  return (
    <ShellContext.Provider value={value}>
      <div className="flex min-h-screen bg-[#f4f6f8] text-ink">
        {mobileOpen && <button className="fixed inset-0 z-30 bg-slate-900/30 md:hidden" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col bg-navy text-slate-300 transition-all md:sticky md:top-0 md:h-screen",
            collapsed && "md:w-[76px]",
            mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
          )}
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(ellipse_at_top_left,rgba(99,102,241,0.35),transparent_70%)]" />
          <div className={cn("relative flex h-16 items-center gap-3 px-4", collapsed && "md:justify-center md:px-2")}>
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-sm font-bold text-white shadow-lg shadow-indigo-900/40">EW</div>
            <div className={cn(collapsed && "md:hidden")}>
              <div className="text-sm font-semibold text-white">Early Warning</div>
              <div className="text-xs text-slate-400">Staff workspace</div>
            </div>
          </div>
          <nav className="relative flex-1 space-y-5 overflow-y-auto px-3 py-3">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <p className={cn("mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500", collapsed && "md:hidden")}>{group.label}</p>
                <div className="space-y-0.5">
                  {group.items.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      title={item.label}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition hover:bg-white/5 hover:text-white",
                          collapsed && "md:justify-center md:px-2",
                          isActive && "font-medium text-white",
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <motion.span layoutId="staff-nav" className="absolute inset-0 rounded-xl bg-white/10 ring-1 ring-white/10" transition={{ type: "spring", stiffness: 420, damping: 36 }} />
                          )}
                          <item.icon className={cn("relative h-4 w-4 shrink-0", isActive && "text-indigo-300")} />
                          <span className={cn("relative flex-1", collapsed && "md:hidden")}>{item.label}</span>
                          {item.to === "/messages" && unreadMessages > 0 && (
                            <span className={cn("relative grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white", collapsed && "md:absolute md:right-1 md:top-1 md:h-4 md:min-w-4")}>
                              {unreadMessages}
                            </span>
                          )}
                          {item.to === "/online" && liveClasses > 0 && (
                            <span className={cn("relative grid h-5 min-w-5 place-items-center rounded-full bg-emerald-500 px-1 text-[10px] font-semibold text-white", collapsed && "md:absolute md:right-1 md:top-1 md:h-4 md:min-w-4")}>
                              {liveClasses}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </nav>
          <div className={cn("relative m-3 rounded-2xl bg-white/5 p-4 text-xs leading-5 text-slate-400 ring-1 ring-white/10", collapsed && "md:hidden")}>
            <p className="font-medium text-slate-200">Staff only</p>
            The score supports a conversation. It never labels a student as a failure, and students cannot see it.
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white/90 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur md:h-16 md:flex-nowrap md:gap-3 md:px-4 md:py-0">
            <button className="rounded-lg p-2 hover:bg-slate-100 md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <Menu className="h-5 w-5" />
            </button>
            <button className="hidden rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:inline-flex" onClick={() => setCollapsed((value) => !value)} aria-label="Collapse sidebar">
              {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            </button>
            <div className="hidden max-w-[16rem] truncate rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 lg:block">
              {meta.term.name} · Week {meta.term.current_week} of {meta.term.total_weeks}
            </div>
            <div className="ml-auto flex items-center gap-1 md:order-last">
              <button className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Notifications" onClick={() => void openBell()}>
                <Bell className="h-5 w-5" />
                {meta.unread_notifications > 0 && (
                  <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
                    {meta.unread_notifications > 9 ? "9+" : meta.unread_notifications}
                  </span>
                )}
              </button>
              <button className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-slate-100" onClick={() => { setMenuOpen((open) => !open); setBellOpen(false); }} aria-label="Account menu">
                <Avatar name={user?.full_name ?? "?"} size="sm" />
                <span className="hidden text-left sm:block">
                  <span className="block max-w-[9rem] truncate text-sm font-medium leading-4">{user?.full_name}</span>
                  <span className="text-xs capitalize text-slate-500">{user?.role}</span>
                </span>
              </button>
            </div>
            <div className="relative order-last w-full min-w-0 md:order-none md:ml-auto md:w-auto md:max-w-md md:flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className="field pl-9"
                placeholder="Search students by name or ID"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search students"
              />
              {results.length > 0 && (
                <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
                  {results.map((student) => (
                    <button
                      key={student.id}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50"
                      onClick={() => {
                        setQuery("");
                        setResults([]);
                        navigate(`/students/${student.id}`);
                      }}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{student.full_name}</span>
                        <span className="text-xs text-slate-500">{student.student_code}</span>
                      </span>
                      <RiskBadge level={student.category} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </header>

          {bellOpen && (
            <div className="fixed right-3 top-[7.25rem] z-30 w-[min(100%-1.5rem,380px)] rounded-2xl border border-slate-200 bg-white shadow-card md:right-4 md:top-16">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <p className="text-sm font-semibold">Staff alerts</p>
                <button
                  className="text-xs font-medium text-indigo-700"
                  onClick={async () => {
                    await api("/api/notifications/read-all", { method: "POST" });
                    await reload();
                    setNotes((items) => items.map((item) => ({ ...item, is_read: true })));
                  }}
                >
                  Mark all read
                </button>
              </div>
              <div className="max-h-[420px] overflow-y-auto">
                {notes.length === 0 && <p className="px-4 py-8 text-sm text-slate-500">No alerts yet.</p>}
                {notes.map((note) => (
                  <button key={note.id} className={cn("block w-full border-b border-slate-50 px-4 py-3 text-left hover:bg-slate-50", !note.is_read && "bg-indigo-50/40")} onClick={() => void readNote(note)}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900">{note.title}</p>
                      {note.risk_level && <RiskBadge level={note.risk_level} />}
                    </div>
                    <p className="mt-1 text-xs leading-5 text-slate-600">{note.message}</p>
                    {note.suggested_action && <p className="mt-1 text-xs text-indigo-700">{note.suggested_action}</p>}
                    <p className="mt-1 text-[11px] text-slate-400">{note.created_at?.slice(0, 10)} · {note.student_code}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {menuOpen && (
            <div className="fixed right-3 top-[7.25rem] z-30 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-card md:right-4 md:top-16">
              <p className="px-2 py-2 text-xs text-slate-500">{user?.email}</p>
              <button
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-slate-50"
                onClick={async () => {
                  await logout();
                  navigate("/login");
                }}
              >
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </div>
          )}

          <main className="min-w-0 px-3 py-5 sm:px-4 md:px-8 md:py-6">
            <AnimatePresence mode="wait">
              <motion.div
                className="min-w-0"
                key={location.pathname}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </ShellContext.Provider>
  );
}
