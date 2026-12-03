/** "LONG_TERM" -> "Long term". */
export function label(code: string | null | undefined): string {
  if (!code) return "";
  return code.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function dateLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = iso.length === 10 ? new Date(iso + "T00:00:00") : new Date(iso);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = iso.length === 10 ? new Date(iso + "T00:00:00") : new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function clock(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "—";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** 95 -> "1 h 35 min", 40 -> "40 min". */
export function minutes(m: number | null | undefined): string {
  if (!m) return "0 min";
  const r = Math.round(m);
  return r < 60 ? `${r} min` : `${Math.floor(r / 60)} h${r % 60 ? ` ${r % 60} min` : ""}`;
}

export function duration(seconds: number | null | undefined): string {
  return minutes((seconds ?? 0) / 60);
}

/** Countdown / stopwatch text: 1500 -> "25:00", 3725 -> "1:02:05". */
export function hms(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Local YYYY-MM-DD for a Date (defaults to now). Prefer the server's date (dashboard.date) for "today". */
export function isoDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

export function mondayOf(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return isoDate(d);
}

export function minuteToTime(m: number | null | undefined): string {
  if (m === null || m === undefined) return "";
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function timeToMinute(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** daysMask bit0 = Monday .. bit6 = Sunday. */
export function daysFromMask(mask: number): string {
  if (mask === 127) return "Every day";
  if (mask === 31) return "Weekdays";
  if (mask === 96) return "Weekends";
  return WEEKDAYS.filter((_, i) => mask & (1 << i)).join(", ");
}

export const LEVEL_LABELS: Record<string, string> = {
  VISION: "Life vision",
  LONG_TERM: "Long-term goal",
  YEARLY: "Yearly goal",
  QUARTERLY: "Quarterly objective",
  MONTHLY: "Monthly goal",
  WEEKLY: "Weekly outcome",
};

export const PACE_LABELS: Record<string, { text: string; tone: string }> = {
  NO_DEADLINE: { text: "No deadline", tone: "bg-surface-2 text-muted" },
  AHEAD: { text: "Ahead", tone: "bg-success-soft text-success" },
  ON_TRACK: { text: "On track", tone: "bg-accent-soft text-accent-strong" },
  BEHIND: { text: "Behind", tone: "bg-warning-soft text-warning" },
  OVERDUE: { text: "Past target", tone: "bg-danger-soft text-danger" },
  DONE: { text: "Done", tone: "bg-success-soft text-success" },
};

/** Time-report kinds in display order with friendly names (nothing is called "wasted"). */
export const KIND_LABELS: Record<string, string> = {
  FOCUS: "Deep work",
  WORK: "Work",
  LEARNING: "Learning",
  HEALTH: "Health",
  RELATIONSHIPS: "Family & friends",
  SPIRITUAL: "Spiritual",
  ESSENTIAL: "Personal",
  REST: "Rest",
  ENTERTAINMENT: "Entertainment",
  SLEEP: "Sleep",
  OTHER: "Other",
};
