import { AnimatePresence, motion } from "framer-motion";
import { BookMarked, CalendarDays, GraduationCap, Home, LogOut, MessageCircle, Video } from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useLiveClasses, useUnreadMessages, useUnreadNotes } from "@/hooks/useUnreadMessages";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/student", short: "Home", label: "My progress", icon: Home, end: true },
  { to: "/student/notes", short: "Notes", label: "Notes", icon: BookMarked, end: false },
  { to: "/student/online", short: "Class", label: "Online class", icon: Video, end: false },
  { to: "/student/attendance", short: "Attend", label: "Attendance", icon: CalendarDays, end: false },
  { to: "/student/messages", short: "Chat", label: "Messages", icon: MessageCircle, end: false },
];

export function StudentShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const unreadMessages = useUnreadMessages();
  const unreadNotes = useUnreadNotes();
  const liveClasses = useLiveClasses();
  const badges: Record<string, number> = { "/student/messages": unreadMessages, "/student/notes": unreadNotes, "/student/online": liveClasses };
  const inRoom = /^\/student\/online\/\d+/.test(location.pathname);

  return (
    <div className="min-h-screen min-h-dvh bg-[#f3f7f6] text-ink">
      <header className="sticky top-0 z-30 border-b border-teal-900/10 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 md:h-16">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-md shadow-teal-200">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-4">Student space</p>
              <p className="truncate text-xs text-slate-500">{user?.full_name}</p>
            </div>
          </div>
          <nav className="mx-auto hidden gap-1 rounded-2xl bg-slate-100/80 p-1 md:flex">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn("relative flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition", isActive ? "text-teal-800" : "text-slate-600 hover:text-slate-900")
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && <motion.span layoutId="student-nav" className="absolute inset-0 rounded-xl bg-white shadow-sm" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
                    <item.icon className="relative h-4 w-4" />
                    <span className="relative">{item.label}</span>
                    {(badges[item.to] ?? 0) > 0 && (
                      <span className={cn("relative grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-semibold text-white", item.to === "/student/online" ? "bg-emerald-500" : "bg-rose-500")}>{badges[item.to]}</span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <button
            className="ml-auto grid h-10 w-10 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Sign out"
            title="Sign out"
            onClick={async () => {
              await logout();
              navigate("/login");
            }}
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>
      <main className={cn("mx-auto min-w-0 max-w-6xl px-4 py-5", inRoom ? "pb-6" : "pb-24 md:pb-6")}>
        <AnimatePresence mode="wait">
          <motion.div key={location.pathname} className="min-w-0" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }}>
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
      {!inRoom && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden" aria-label="Student pages">
          <div className="grid grid-cols-5">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => cn("flex flex-col items-center gap-1 px-1 py-2 text-[11px] font-medium", isActive ? "text-teal-700" : "text-slate-500")}
              >
                <span className="relative">
                  <item.icon className="h-5 w-5" />
                  {(badges[item.to] ?? 0) > 0 && (
                    <span className={cn("absolute -right-2 -top-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-semibold text-white", item.to === "/student/online" ? "bg-emerald-500" : "bg-rose-500")}>
                      {badges[item.to]}
                    </span>
                  )}
                </span>
                {item.short}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
