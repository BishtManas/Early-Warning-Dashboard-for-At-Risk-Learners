import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn, titleCase } from "@/lib/utils";
import type { RiskLevel, Trend } from "@/types";

const riskClass: Record<RiskLevel, string> = {
  low: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  medium: "bg-amber-50 text-amber-800 ring-amber-600/15",
  high: "bg-red-50 text-red-700 ring-red-600/15",
};

export function RiskBadge({ level }: { level: RiskLevel | null }) {
  if (!level) return <span className="text-xs text-slate-400">No score</span>;
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1", riskClass[level])}>
      {titleCase(level)}
    </span>
  );
}

const trendClass: Record<Trend, string> = {
  improving: "text-emerald-700",
  stable: "text-slate-500",
  declining: "text-red-700",
};

export function TrendMark({ trend, change }: { trend: Trend | null; change: number | null }) {
  if (!trend) return <span className="text-slate-400">—</span>;
  const Icon = trend === "improving" ? ArrowDownRight : trend === "declining" ? ArrowUpRight : Minus;
  const delta = change === null || change === undefined ? "" : change > 0 ? ` +${change}` : ` ${change}`;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", trendClass[trend])}>
      <Icon className="h-3.5 w-3.5" />
      {titleCase(trend)}
      {delta}
    </span>
  );
}
