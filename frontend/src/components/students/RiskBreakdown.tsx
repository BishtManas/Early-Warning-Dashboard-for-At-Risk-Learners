import type { Factor } from "@/types";

const tone: Record<string, string> = {
  attendance: "bg-indigo-600",
  assignment: "bg-cyan-600",
  test: "bg-violet-600",
};

export function RiskBreakdown({ factors, score }: { factors: Factor[]; score: number | null }) {
  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
          <span>How the {score ?? 0} points are split</span>
          <span>Out of 100</span>
        </div>
        <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
          {factors.map((factor) => (
            <div
              key={factor.factor}
              className={tone[factor.factor] ?? "bg-slate-400"}
              style={{ width: `${factor.points}%` }}
              title={`${factor.metric_label}: ${factor.points}`}
            />
          ))}
        </div>
      </div>
      {factors.map((factor) => (
        <div key={factor.factor}>
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className="font-medium text-slate-800">{factor.metric_label}</span>
            <span className="tabular-nums text-slate-500">
              {factor.points} / {factor.max_points}
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div
              className={`h-2 rounded-full ${tone[factor.factor] ?? "bg-slate-400"}`}
              style={{ width: `${factor.max_points ? (factor.points / factor.max_points) * 100 : 0}%` }}
            />
          </div>
          <p className="mt-1.5 text-sm leading-6 text-slate-600">{factor.explanation}</p>
        </div>
      ))}
    </div>
  );
}
