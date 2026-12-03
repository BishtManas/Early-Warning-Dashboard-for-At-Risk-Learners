import {
  Bell,
  ChevronsLeft,
  ChevronsRight,
  Database,
  FileBarChart,
  HeartHandshake,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldAlert,
  Users,
} from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { api } from "@/services/api";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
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

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/students", label: "Students", icon: Users, end: false },
  { to: "/risk", label: "Risk Analysis", icon: ShieldAlert, end: false },
  { to: "/replay", label: "Early-Warning Timeline", icon: History, end: false },
  { to: "/interventions", label: "Interventions", icon: HeartHandshake, end: false },
  { to: "/reports", label: "Reports & Analytics", icon: FileBarChart, end: false },
  { to: "/data", label: "Data Management", icon: Database, end: false },
  { to: "/settings", label: "Settings", icon: Settings, end: false },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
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
            "fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white transition-all md:sticky md:top-0 md:h-screen",
            collapsed && "md:w-[76px]",
            mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
          )}
        >
          <div className={cn("flex h-16 items-center gap-3 px-4", collapsed && "md:justify-center md:px-2")}>
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-700 text-sm font-semibold text-white">EW</div>
            <div className={cn(collapsed && "md:hidden")}>
              <div className="text-sm font-semibold">Early Warning</div>
              <div className="text-xs text-slate-500">At-risk learners</div>
            </div>
          </div>
          <nav className="flex-1 space-y-1 px-3">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={item.label}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50",
                    collapsed && "md:justify-center md:px-2",
                    isActive && "bg-indigo-50 font-medium text-indigo-800",
                  )
                }
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span className={cn(collapsed && "md:hidden")}>{item.label}</span>
              </NavLink>
            ))}
          </nav>
          <div className={cn("border-t border-slate-100 p-4 text-xs leading-5 text-slate-500", collapsed && "md:hidden")}>
            Staff only. This score supports a conversation. It does not label a student as a failure.
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur">
            <button className="rounded-lg p-2 hover:bg-slate-100 md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <Menu className="h-5 w-5" />
            </button>
            <button className="hidden rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:inline-flex" onClick={() => setCollapsed((value) => !value)} aria-label="Collapse sidebar">
              {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            </button>
            <div className="hidden rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 lg:block">
              {meta.term.name} · Week {meta.term.current_week} of {meta.term.total_weeks}
            </div>
            <div className="relative ml-auto w-full max-w-md">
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
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50"
                      onClick={() => {
                        setQuery("");
                        setResults([]);
                        navigate(`/students/${student.id}`);
                      }}
                    >
                      <span>
                        <span className="font-medium">{student.full_name}</span>
                        <span className="ml-2 text-xs text-slate-500">{student.student_code}</span>
                      </span>
                      <RiskBadge level={student.category} />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Notifications" onClick={() => void openBell()}>
              <Bell className="h-5 w-5" />
              {meta.unread_notifications > 0 && (
                <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
                  {meta.unread_notifications > 9 ? "9+" : meta.unread_notifications}
                </span>
              )}
            </button>
            <button className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-slate-100" onClick={() => { setMenuOpen((open) => !open); setBellOpen(false); }}>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-800">
                {user?.full_name.slice(0, 1)}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block text-sm font-medium leading-4">{user?.full_name}</span>
                <span className="text-xs capitalize text-slate-500">{user?.role}</span>
              </span>
            </button>
          </header>

          {bellOpen && (
            <div className="fixed right-4 top-16 z-30 w-[min(100%-2rem,380px)] rounded-2xl border border-slate-200 bg-white shadow-card">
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
            <div className="fixed right-4 top-16 z-30 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-card">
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

          <main className="px-4 py-6 md:px-8">
            <Outlet />
          </main>
        </div>
      </div>
    </ShellContext.Provider>
  );
}
