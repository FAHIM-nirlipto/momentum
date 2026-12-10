import {
  BarChart3, BookOpenCheck, Brain, Clock, Flag, GraduationCap, History, Home, ListChecks, MessageCircle, NotebookPen, Repeat,
  ShieldBan, Sprout, Timer, TrendingUp, Users, CalendarDays,
} from "lucide-react";

export type NavIcon = typeof Home;
export interface SubItem {
  to: string;
  label: string;
  icon: NavIcon;
  /** Extra path prefixes that belong to this tab (detail pages). */
  match?: string[];
}
export interface Area {
  key: string;
  label: string;
  /** One-line promise shown under the area tabs on wide screens. */
  hint: string;
  icon: NavIcon;
  to: string;
  items: SubItem[];
}

/**
 * Five areas instead of sixteen menu items ("eliminate the unnecessary", Powerful Focus day 5; "make the right action
 * obvious", Atomic Habits ch. 6). Each area keeps its tools one tap away as tabs, so nothing was removed.
 */
export const AREAS: Area[] = [
  {
    key: "today",
    label: "Today",
    hint: "One highlight, a few key tasks, your habits.",
    icon: Home,
    to: "/today",
    items: [
      { to: "/today", label: "Today", icon: Home },
      { to: "/planner", label: "Plan & tasks", icon: CalendarDays },
    ],
  },
  {
    key: "focus",
    label: "Focus",
    hint: "One outcome, one block of time.",
    icon: Timer,
    to: "/focus",
    items: [
      { to: "/focus", label: "Start a session", icon: Timer },
      { to: "/focus/history", label: "Sessions", icon: History, match: ["/focus/sessions"] },
      { to: "/distractions", label: "Distractions", icon: ShieldBan },
      { to: "/time", label: "Time", icon: Clock },
    ],
  },
  {
    key: "habits",
    label: "Habits",
    hint: "Small actions, repeated. Never miss twice.",
    icon: Repeat,
    to: "/habits",
    items: [
      { to: "/habits", label: "My habits", icon: ListChecks },
      { to: "/behavior", label: "Break a habit", icon: Brain },
    ],
  },
  {
    key: "grow",
    label: "Grow",
    hint: "Who you're becoming: goals and skills.",
    icon: TrendingUp,
    to: "/goals",
    items: [
      { to: "/goals", label: "Goals", icon: Flag },
      { to: "/academy", label: "Skills", icon: GraduationCap },
      { to: "/growth", label: "Garden", icon: Sprout },
      { to: "/groups", label: "Groups", icon: Users },
    ],
  },
  {
    key: "reflect",
    label: "Reflect",
    hint: "Look back briefly, adjust, start again.",
    icon: BookOpenCheck,
    to: "/review/daily",
    items: [
      { to: "/review/daily", label: "Evening", icon: NotebookPen },
      { to: "/review/weekly", label: "Weekly review", icon: BookOpenCheck },
      { to: "/analytics", label: "Insights", icon: BarChart3 },
      { to: "/coach", label: "Coach", icon: MessageCircle },
    ],
  },
];

function matches(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(prefix + "/");
}

/** The sub item that owns this path (longest prefix wins, so /focus/history beats /focus). */
export function activeItem(pathname: string): { area: Area; item: SubItem } | null {
  let best: { area: Area; item: SubItem; len: number } | null = null;
  for (const area of AREAS) {
    for (const item of area.items) {
      for (const p of [item.to, ...(item.match ?? [])]) {
        if (matches(pathname, p) && (!best || p.length > best.len)) best = { area, item, len: p.length };
      }
    }
  }
  return best && { area: best.area, item: best.item };
}
