import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { RiskLevel } from "@/types";

const RISK_COLOR: Record<RiskLevel, string> = {
  low: "#059669",
  medium: "#d97706",
  high: "#dc2626",
};

const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid #e6e8ee",
  boxShadow: "0 8px 24px rgba(15,23,42,0.08)",
  fontSize: 12,
};

export function RiskDonut({ data }: { data: { category: RiskLevel; count: number; percent: number }[] }) {
  const total = data.reduce((sum, item) => sum + item.count, 0);
  return (
    <div className="grid items-center gap-2 sm:grid-cols-[180px_1fr]">
      <div className="relative h-48">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="count" nameKey="category" innerRadius={58} outerRadius={78} paddingAngle={2} stroke="none">
              {data.map((item) => (
                <Cell key={item.category} fill={RISK_COLOR[item.category]} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-2xl font-semibold tabular-nums">{total}</div>
          <div className="text-xs text-slate-500">students</div>
        </div>
      </div>
      <ul className="space-y-2">
        {data.map((item) => (
          <li key={item.category} className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 capitalize text-slate-700">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: RISK_COLOR[item.category] }} />
              {item.category} risk
            </span>
            <span className="tabular-nums text-slate-500">
              {item.count} · {item.percent}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TrendLine({
  data,
  dataKey,
  color,
  name,
}: {
  data: object[];
  dataKey: string;
  color: string;
  name: string;
}) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid stroke="#eef0f4" vertical={false} />
          <XAxis dataKey="week" tick={{ fill: "#64748b", fontSize: 12 }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fill: "#64748b", fontSize: 12 }} tickLine={false} axisLine={false} domain={[0, 100]} />
          <Tooltip contentStyle={tooltipStyle} labelFormatter={(label) => `Week ${label}`} />
          <Line type="monotone" dataKey={dataKey} name={name} stroke={color} strokeWidth={2.4} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ProgressLines({ data }: { data: object[] }) {
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid stroke="#eef0f4" vertical={false} />
          <XAxis dataKey="week" tick={{ fill: "#64748b", fontSize: 12 }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fill: "#64748b", fontSize: 12 }} tickLine={false} axisLine={false} domain={[0, 100]} />
          <Tooltip contentStyle={tooltipStyle} labelFormatter={(label) => `Week ${label}`} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Line type="monotone" dataKey="attendance" name="Attendance %" stroke="#0d9488" strokeWidth={2.4} dot={false} />
          <Line type="monotone" dataKey="assignments" name="Assignments handed in %" stroke="#6366f1" strokeWidth={2.4} dot={false} />
          <Line type="monotone" dataKey="test_score" name="Weekly test" stroke="#f59e0b" strokeWidth={2.4} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MovementBars({ data }: { data: { label: string; count: number; to: string }[] }) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 8, left: 24, bottom: 0 }}>
          <CartesianGrid stroke="#eef0f4" horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={{ fill: "#64748b", fontSize: 12 }} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="label" width={118} tick={{ fill: "#475569", fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={14}>
            {data.map((item) => (
              <Cell key={item.label} fill={item.to === "low" || (item.to === "medium" && item.label.startsWith("High")) ? "#059669" : "#dc2626"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ComparisonChart({
  before,
  after,
}: {
  before: { attendance: number; assignment_completion: number; test_average: number };
  after: { attendance: number; assignment_completion: number; test_average: number };
}) {
  const data = [
    { metric: "Attendance", before: before.attendance, after: after.attendance },
    { metric: "Assignments", before: before.assignment_completion, after: after.assignment_completion },
    { metric: "Tests", before: before.test_average, after: after.test_average },
  ];
  return (
    <div className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid stroke="#eef0f4" vertical={false} />
          <XAxis dataKey="metric" tick={{ fill: "#64748b", fontSize: 12 }} tickLine={false} axisLine={false} />
          <YAxis domain={[0, 100]} tick={{ fill: "#64748b", fontSize: 12 }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Legend />
          <Bar dataKey="before" name="At intervention" fill="#94a3b8" radius={[6, 6, 0, 0]} />
          <Bar dataKey="after" name="Latest week after" fill="#4338ca" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
