import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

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

export async function download(path: string, filename: string) {
  const token = localStorage.getItem("ewd_token");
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
