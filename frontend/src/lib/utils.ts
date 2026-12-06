import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { getToken } from "@/lib/session";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function titleCase(value: string | null | undefined) {
  if (!value) return "—";
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function signed(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return value > 0 ? `+${value}` : String(value);
}

export function patternLabel(pattern: string | null | undefined) {
  const labels: Record<string, string> = {
    scripted_recovery: "Demo story: decline, then recovery",
    recovery: "Improves after a difficult stretch",
    high: "Consistently strong",
    attendance_decline: "Declining attendance",
    missing_assignments: "Missing assignments",
    test_decline: "Declining test scores",
    multiple: "Several problems at once",
    irregular: "Irregular performance",
  };
  if (!pattern) return "Added by staff";
  return labels[pattern] ?? titleCase(pattern);
}

export function initials(name: string | null | undefined) {
  if (!name) return "?";
  const parts = name.replace(/^Dr\.\s*/, "").split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "");
}

export function timeAgo(iso: string) {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 45) return "just now";
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export async function download(path: string, filename: string) {
  const token = getToken();
  const response = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!response.ok) {
    throw new Error("The file could not be downloaded.");
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
