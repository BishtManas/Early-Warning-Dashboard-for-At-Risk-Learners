import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useState } from "react";
import { useShell } from "@/components/layout/AppShell";
import { ErrorBlock, LoadingBlock } from "@/components/layout/States";
import { StudentTable } from "@/components/students/StudentTable";
import { Button } from "@/components/ui/button";
import { useApiData } from "@/hooks/useApiData";
import { cn } from "@/lib/utils";
import type { Replay, RiskLevel } from "@/types";

const DOT: Record<RiskLevel, string> = {
  low: "bg-emerald-500",
  medium: "bg-amber-500",
  high: "bg-red-500",
};

export function SemesterReplay() {
  const { meta } = useShell();
  const [week, setWeek] = useState(1);
  const [classId, setClassId] = useState("");
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(900);
  const query = classId ? `&class_id=${classId}` : "";
  const result = useApiData<Replay>(`/api/replay?week=${week}${query}`);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setWeek((current) => {
        if (current >= meta.term.total_weeks) {
          setPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, speed);
    return () => window.clearInterval(timer);
  }, [playing, speed, meta.term.total_weeks]);

  if (result.error) return <ErrorBlock message={result.error} onRetry={result.reload} />;
  const data = result.data;

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-2xl font-semibold tracking-tight">Early-warning timeline</h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">
          Move through the semester. Every score is recalculated from the records known at that week. The story does not peek ahead.
        </p>
      </div>
      <section className="card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="icon" variant="outline" aria-label="Previous week" onClick={() => setWeek((value) => Math.max(1, value - 1))}><SkipBack className="h-4 w-4" /></Button>
          <Button size="icon" aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying((value) => !value)}>
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </Button>
          <Button size="icon" variant="outline" aria-label="Next week" onClick={() => setWeek((value) => Math.min(meta.term.total_weeks, value + 1))}><SkipForward className="h-4 w-4" /></Button>
          <span className="px-2 text-sm font-medium">Week {week} of {meta.term.total_weeks}</span>
          <select className="field ml-auto w-36" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} aria-label="Playback speed">
            <option value={1400}>0.5×</option>
            <option value={900}>1×</option>
            <option value={450}>2×</option>
          </select>
          <select className="field w-56" value={classId} onChange={(event) => setClassId(event.target.value)}>
            <option value="">All classes</option>
            {meta.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
        <input className="mt-4 w-full accent-indigo-700" type="range" min={1} max={meta.term.total_weeks} value={week} onChange={(event) => setWeek(Number(event.target.value))} aria-label="Week slider" />
      </section>

      {!data ? <div className="mt-4"><LoadingBlock /></div> : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {(["low", "medium", "high"] as RiskLevel[]).map((level) => (
              <div key={level} className="card p-4">
                <p className="text-xs uppercase tracking-wide text-slate-500">{level} risk</p>
                <p className="mt-1 text-3xl font-semibold tabular-nums">{data.counts[level]}</p>
              </div>
            ))}
          </div>

          {data.spotlight && (
            <section className="card mt-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-indigo-700">Demonstration student</p>
                  <h2 className="text-xl font-semibold">{data.spotlight.student.full_name}</h2>
                  <p className="text-sm text-slate-500">
                    Week {data.week} score {data.spotlight.student.score ?? "—"} · {data.spotlight.student.category ?? "no score"}
                    {data.spotlight.first_flag_week && data.spotlight.first_flag_week <= data.week ? ` · first flag in week ${data.spotlight.first_flag_week}` : ""}
                    {data.spotlight.first_high_week && data.spotlight.first_high_week <= data.week ? ` · high risk in week ${data.spotlight.first_high_week}` : ""}
                  </p>
                </div>
                <a className="text-sm font-medium text-indigo-700" href={`/students/${data.spotlight.student.id}?week=${week}`}>Open this week’s profile</a>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {data.spotlight.strip.map((item) => (
                  <button key={item.week} title={item.week <= data.week ? `Week ${item.week}: ${item.category}, ${item.score}` : `Week ${item.week}`} className={cn("h-8 w-8 rounded-md text-[11px] font-medium", item.week <= data.week ? `${DOT[item.category]} text-white` : "bg-slate-200 text-slate-600", item.week === data.week && "ring-2 ring-offset-2 ring-slate-900")} onClick={() => setWeek(item.week)}>
                    {item.week}
                  </button>
                ))}
              </div>
              <p className="mt-4 text-sm leading-6 text-slate-700">{data.spotlight.explanation}</p>
            </section>
          )}

          <section className="card mt-4 overflow-hidden">
            <div className="px-5 pt-5">
              <h2 className="font-semibold">Newly flagged this week</h2>
              <p className="text-sm text-slate-500">{data.movement.summary}</p>
            </div>
            <StudentTable rows={data.newly_flagged} weekQuery={`?week=${week}`} />
          </section>
          <section className="card mt-4 overflow-hidden">
            <div className="px-5 pt-5">
              <h2 className="font-semibold">Everyone in week {data.week}</h2>
            </div>
            <StudentTable rows={data.students} weekQuery={`?week=${week}`} />
          </section>
        </>
      )}
    </div>
  );
}
