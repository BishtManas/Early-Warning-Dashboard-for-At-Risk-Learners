import { motion, type Variants } from "framer-motion";
import { ArrowRight, BookMarked, BookOpenCheck, CalendarCheck, CheckCircle2, CircleDashed, HeartHandshake, Lock, MessageCircle, Sparkles, Trophy, Video } from "lucide-react";
import { Link } from "react-router-dom";
import { ProgressLines } from "@/components/charts/Charts";
import { ErrorBlock, LoadingBlock } from "@/components/layout/States";
import { SubjectChip } from "@/components/notes/NoteParts";
import { Ring } from "@/components/ui/ring";
import { useApiData } from "@/hooks/useApiData";
import { cn, greeting, titleCase } from "@/lib/utils";
import type { NoteList, OnlineClassList, StudentOverview } from "@/types";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const rise: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: (index: number) => ({ opacity: 1, y: 0, transition: { delay: index * 0.07, duration: 0.4, ease: EASE } }),
};

export function StudentHome() {
  const { data, error, loading, reload } = useApiData<StudentOverview>("/api/me/overview");
  const notes = useApiData<NoteList>("/api/notes");
  const classes = useApiData<OnlineClassList>("/api/online-classes");
  const liveClass = classes.data?.items.find((item) => item.status === "live");
  if (loading) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error || "Nothing to show yet."} onRetry={reload} />;

  const { student, term, totals, goals, series, support } = data;
  const first = student.full_name.split(" ")[0];
  const goalsMet = goals.filter((goal) => goal.met).length;
  const termProgress = (term.current_week / term.total_weeks) * 100;
  const assignmentRate = totals.assignments_assigned ? (totals.assignments_submitted / totals.assignments_assigned) * 100 : 0;

  return (
    <div className="space-y-5">
      {liveClass && (
        <Link to={`/student/online/${liveClass.id}`} className="flex items-center gap-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-700 p-4 text-white shadow-lg shadow-emerald-900/10">
          <span className="relative grid h-11 w-11 place-items-center rounded-xl bg-white/15">
            <span className="absolute inset-0 animate-ping rounded-xl bg-white/20" />
            <Video className="relative h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold uppercase tracking-wide text-emerald-100">Live now</span>
            <span className="block truncate text-lg font-semibold">{liveClass.title}</span>
            <span className="block text-sm text-emerald-50/90">{liveClass.host_name} · {liveClass.subject}</span>
          </span>
          <span className="hidden rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-800 sm:block">Join class</span>
        </Link>
      )}
      <motion.section
        variants={rise}
        initial="hidden"
        animate="show"
        custom={0}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-600 via-emerald-600 to-teal-800 p-6 text-white shadow-xl shadow-teal-900/10 sm:p-8"
      >
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-emerald-300/20 blur-3xl" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="flex items-center gap-2 text-sm font-medium text-teal-100">
              <Sparkles className="h-4 w-4" /> {term.name}
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              {greeting()}, {first}
            </h1>
            <p className="mt-2 max-w-lg text-sm leading-6 text-teal-50/90">
              {student.class_name} · {student.student_code}. Here is how your term is going. You are meeting {goalsMet} of {goals.length} weekly goals right now.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/student/messages" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-teal-800 shadow-lg shadow-teal-900/20 transition hover:-translate-y-0.5">
                <MessageCircle className="h-4 w-4" /> Message a teacher
              </Link>
              <Link to="/student/attendance" className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/30 transition hover:bg-white/25">
                <CalendarCheck className="h-4 w-4" /> See my attendance
              </Link>
            </div>
          </div>
          <div className="flex items-center gap-4 rounded-2xl bg-white/10 p-4 ring-1 ring-white/20 backdrop-blur">
            <Ring value={termProgress} color="#ffffff" track="rgba(255,255,255,0.2)" size={96}>
              <div>
                <p className="text-2xl font-semibold leading-none">{term.current_week}</p>
                <p className="text-[10px] uppercase tracking-wide text-teal-100">of {term.total_weeks}</p>
              </div>
            </Ring>
            <div>
              <p className="text-sm font-semibold">Week {term.current_week}</p>
              <p className="text-xs text-teal-100">{Math.round(termProgress)}% of the term done</p>
            </div>
          </div>
        </div>
      </motion.section>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          index={1}
          icon={CalendarCheck}
          label="Attendance"
          value={totals.attendance_percent === null ? "—" : `${totals.attendance_percent}%`}
          detail={`${totals.lessons_attended} of ${totals.lessons_held} lessons`}
          ring={totals.attendance_percent ?? 0}
          color="#0d9488"
        />
        <StatCard
          index={2}
          icon={BookOpenCheck}
          label="Assignments"
          value={`${totals.assignments_submitted}/${totals.assignments_assigned}`}
          detail={`${Math.round(assignmentRate)}% handed in this term`}
          ring={assignmentRate}
          color="#6366f1"
        />
        <StatCard
          index={3}
          icon={Trophy}
          label="Weekly tests"
          value={totals.test_average === null ? "—" : String(totals.test_average)}
          detail={`Average · best ${totals.best_test ?? "—"} · latest ${totals.latest_test ?? "—"}`}
          ring={totals.test_average ?? 0}
          color="#f59e0b"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <motion.section variants={rise} initial="hidden" animate="show" custom={4} className="card p-5">
          <h2 className="font-semibold">Your week-by-week progress</h2>
          <p className="mb-3 text-sm text-slate-500">All three lines use a 0 to 100 scale.</p>
          <ProgressLines data={series} />
        </motion.section>

        <motion.section variants={rise} initial="hidden" animate="show" custom={5} className="card p-5">
          <h2 className="font-semibold">Goals for the last {data.window_weeks} weeks</h2>
          <p className="mb-4 text-sm text-slate-500">Small targets that keep the term on track.</p>
          <ul className="space-y-3">
            {goals.map((goal) => (
              <li key={goal.key} className={cn("flex items-start gap-3 rounded-2xl border p-3", goal.met ? "border-emerald-100 bg-emerald-50/60" : "border-slate-100 bg-slate-50")}>
                {goal.met ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> : <CircleDashed className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{goal.label}</p>
                    <span className="text-xs font-medium text-slate-600">{goal.value}</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Target: {goal.target}. {goal.met ? "Nice work, keep it up." : "Not there yet, and that is fine. Ask a teacher if you want a plan."}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </motion.section>
      </div>

      {notes.data && notes.data.items.length > 0 && (
        <motion.section variants={rise} initial="hidden" animate="show" custom={6} className="card p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookMarked className="h-4 w-4 text-violet-600" />
              <h2 className="font-semibold">Latest notes from your teachers</h2>
              {notes.data.unread > 0 && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">{notes.data.unread} new</span>}
            </div>
            <Link to="/student/notes" className="text-sm font-medium text-violet-700 hover:underline">See all</Link>
          </div>
          <ul className="grid gap-2 md:grid-cols-3">
            {notes.data.items.slice(0, 3).map((note) => (
              <li key={note.id}>
                <Link to="/student/notes" className="block h-full rounded-xl border border-slate-100 p-3 transition hover:border-violet-200 hover:bg-violet-50/40">
                  <div className="flex items-center justify-between gap-2">
                    <SubjectChip subject={note.subject} />
                    {note.is_new && <span className="text-[10px] font-bold uppercase text-rose-600">New</span>}
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm font-medium text-slate-900">{note.title}</p>
                  <p className="mt-1 text-xs text-slate-500">{note.author_name}</p>
                </Link>
              </li>
            ))}
          </ul>
        </motion.section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <motion.section variants={rise} initial="hidden" animate="show" custom={6} className="card p-5">
          <div className="mb-3 flex items-center gap-2">
            <HeartHandshake className="h-4 w-4 text-teal-600" />
            <h2 className="font-semibold">Support sessions</h2>
          </div>
          {support.length === 0 ? (
            <p className="text-sm text-slate-500">No sessions booked. If you would like extra help, send a message to any of your teachers.</p>
          ) : (
            <ul className="space-y-2">
              {support.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{item.type}</p>
                    <p className="text-xs text-slate-500">
                      {new Date(item.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                      {item.mentor && ` with ${item.mentor}`}
                      {item.follow_up_date && ` · check-in ${new Date(item.follow_up_date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`}
                    </p>
                  </div>
                  <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", item.status === "completed" ? "bg-emerald-50 text-emerald-700" : item.status === "in_progress" ? "bg-sky-50 text-sky-700" : "bg-slate-100 text-slate-600")}>
                    {titleCase(item.status)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </motion.section>

        <motion.section variants={rise} initial="hidden" animate="show" custom={7} className="card flex flex-col justify-between bg-gradient-to-br from-white to-teal-50/60 p-5">
          <div>
            <h2 className="font-semibold">Stuck on something?</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Your teachers would rather hear from you early. Ask about a topic, a deadline, or just say you are finding the week hard.
            </p>
          </div>
          <Link to="/student/messages" className="mt-4 inline-flex w-fit items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700">
            Open messages <ArrowRight className="h-4 w-4" />
          </Link>
        </motion.section>
      </div>

      <p className="flex items-center gap-2 text-xs text-slate-500">
        <Lock className="h-3.5 w-3.5" /> Only you and your teachers can see this page.
      </p>
    </div>
  );
}

function StatCard({
  index,
  icon: Icon,
  label,
  value,
  detail,
  ring,
  color,
}: {
  index: number;
  icon: typeof Trophy;
  label: string;
  value: string;
  detail: string;
  ring: number;
  color: string;
}) {
  return (
    <motion.article variants={rise} initial="hidden" animate="show" custom={index} whileHover={{ y: -3 }} className="card flex items-center gap-4 p-5">
      <Ring value={ring} color={color} size={76} stroke={8}>
        <Icon className="h-5 w-5" style={{ color }} />
      </Ring>
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <p className="text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
        <p className="truncate text-xs text-slate-500">{detail}</p>
      </div>
    </motion.article>
  );
}
