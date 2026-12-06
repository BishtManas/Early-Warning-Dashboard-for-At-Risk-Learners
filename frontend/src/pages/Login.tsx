import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BriefcaseBusiness, CalendarCheck2, GraduationCap, Lightbulb, MessageCircle, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { homeFor, useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

type Side = "staff" | "student";

const ACCOUNTS: Record<Side, { name: string; role: string; email: string; password: string }[]> = {
  staff: [
    { name: "Rohan Mehta", role: "Teacher", email: "teacher@ewd.edu", password: "Teacher@123" },
    { name: "Dr. Meera Iyer", role: "Teacher · mentor", email: "meera@ewd.edu", password: "Teacher@123" },
    { name: "Ananya Krishnan", role: "Administrator", email: "admin@ewd.edu", password: "Admin@123" },
  ],
  student: [
    { name: "Rahul Sharma", role: "Student · CS-A", email: "rahul@student.ewd.edu", password: "Student@123" },
    { name: "Ananya Joshi", role: "Student · CS-A", email: "ananya@student.ewd.edu", password: "Student@123" },
  ],
};

const FEATURES = [
  { icon: ShieldCheck, text: "Transparent 0 to 100 screening score that explains itself" },
  { icon: CalendarCheck2, text: "Lesson-by-lesson attendance register for teachers" },
  { icon: MessageCircle, text: "Direct chat between teachers and students" },
];

export function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [side, setSide] = useState<Side>("staff");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (user) return <Navigate to={homeFor(user)} replace />;

  async function signIn(nextEmail: string, nextPassword: string) {
    setBusy(nextEmail);
    setError(null);
    try {
      const signedIn = await login(nextEmail, nextPassword);
      navigate(homeFor(signedIn));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(null);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void signIn(email, password);
  }

  const student = side === "student";

  return (
    <div className="grid min-h-dvh w-full min-w-0 bg-white lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <motion.div
          className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-indigo-600/40 blur-3xl"
          animate={{ x: [0, 40, 0], y: [0, 30, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          className="pointer-events-none absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-teal-500/25 blur-3xl"
          animate={{ x: [0, -30, 0], y: [0, -40, 0] }}
          transition={{ duration: 16, repeat: Infinity, ease: "easeInOut" }}
        />
        <div className="relative flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-sm font-bold shadow-lg shadow-indigo-900/50">EW</div>
          <div>
            <p className="font-semibold">Early Warning</p>
            <p className="text-sm text-slate-400">Support for every learner</p>
          </div>
        </div>
        <div className="relative max-w-lg">
          <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-5xl font-semibold leading-[1.1] tracking-tight">
            Notice early.
            <br />
            <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-teal-300 bg-clip-text text-transparent">Help sooner.</span>
          </motion.h1>
          <p className="mt-5 text-base leading-7 text-slate-300">
            Teachers see who might need a check-in and why. Students see their own progress, goals, and a direct line to their teachers.
          </p>
          <ul className="mt-8 space-y-3">
            {FEATURES.map((item, index) => (
              <motion.li
                key={item.text}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.2 + index * 0.1 }}
                className="flex items-center gap-3 rounded-2xl bg-white/5 px-4 py-3 text-sm text-slate-200 ring-1 ring-white/10"
              >
                <item.icon className="h-4 w-4 text-indigo-300" />
                {item.text}
              </motion.li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-slate-500">Risk scores are visible to staff only. Students never see a risk label.</p>
      </section>

      <section className="flex w-full min-w-0 items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="w-full min-w-0 max-w-md">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-sm font-bold text-white">EW</div>
            <div>
              <p className="font-semibold text-ink">Early Warning</p>
              <p className="text-sm text-slate-500">Support for every learner</p>
            </div>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Welcome back</h2>
          <p className="mt-2 text-sm text-slate-500">Choose who you are, then pick a demo account or type your own details.</p>

          <div className="mt-6 grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1" role="tablist" aria-label="Account type">
            {(["staff", "student"] as Side[]).map((value) => (
              <button
                key={value}
                role="tab"
                aria-selected={side === value}
                onClick={() => {
                  setSide(value);
                  setError(null);
                }}
                className={cn("relative flex items-center justify-center gap-2 rounded-xl px-2 py-2.5 text-xs font-medium transition sm:text-sm", side === value ? "text-ink" : "text-slate-500 hover:text-slate-700")}
              >
                {side === value && <motion.span layoutId="login-tab" className="absolute inset-0 rounded-xl bg-white shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                {value === "staff" ? <BriefcaseBusiness className="relative h-4 w-4" /> : <GraduationCap className="relative h-4 w-4" />}
                <span className="relative">{value === "staff" ? "Teacher / Staff" : "Student"}</span>
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div key={side} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="mt-5 grid gap-2">
              {ACCOUNTS[side].map((account) => (
                <button
                  key={account.email}
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void signIn(account.email, account.password)}
                  className={cn(
                    "group flex items-center gap-3 rounded-2xl border border-slate-200 p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60",
                    student ? "hover:border-teal-300" : "hover:border-indigo-300",
                  )}
                >
                  <Avatar name={account.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900">{account.name}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {account.role} · {account.email} · {account.password}
                    </span>
                  </span>
                  <span className={cn("text-xs font-medium", student ? "text-teal-700" : "text-indigo-700")}>
                    {busy === account.email ? "Signing in…" : <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />}
                  </span>
                </button>
              ))}
            </motion.div>
          </AnimatePresence>

          <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" /> or sign in with email <span className="h-px flex-1 bg-slate-200" />
          </div>

          <form className="grid gap-3" onSubmit={submit}>
            <label className="grid gap-1 text-sm">
              Email
              <input className="field h-11" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={student ? "you@student.ewd.edu" : "you@ewd.edu"} required />
            </label>
            <label className="grid gap-1 text-sm">
              Password
              <input className="field h-11" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
            </label>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button className={cn("h-11 w-full", student && "bg-teal-600 hover:bg-teal-700")} type="submit" disabled={busy !== null}>
              {busy === email && email ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <p className="mt-6 flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
            To try the chat, open this page in a second browser tab and sign in as the other person. Each tab keeps its own login.
          </p>
        </div>
      </section>
    </div>
  );
}
