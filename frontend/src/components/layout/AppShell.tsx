import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  BarChart3, Bell, BookOpenCheck, Brain, CalendarDays, Clock, Flag, GraduationCap, Home, LogOut, Menu, MessageCircle,
  Moon, NotebookPen, Repeat, Settings, ShieldBan, ShieldCheck, Sprout, Sun, Timer, Users, X,
} from "lucide-react";
import { http } from "@/lib/api";
import { hms, timeAgo } from "@/lib/format";
import type { AppNotification, FocusSession } from "@/lib/types";
import { useAuth } from "@/stores/auth";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Logo } from "./Shared";
import { useNow } from "@/lib/hooks";

type Item = { to: string; label: string; icon: typeof Home; end?: boolean };

const GROUPS: { title: string; items: Item[] }[] = [
  { title: "", items: [{ to: "/today", label: "Today", icon: Home }] },
  {
    title: "Act",
    items: [
      { to: "/planner", label: "Planner", icon: CalendarDays },
      { to: "/focus", label: "Deep focus", icon: Timer, end: true },
      { to: "/habits", label: "Habits", icon: Repeat },
      { to: "/time", label: "Time", icon: Clock },
    ],
  },
  {
    title: "Grow",
    items: [
      { to: "/goals", label: "Goals", icon: Flag },
      { to: "/academy", label: "Skill academy", icon: GraduationCap },
      { to: "/behavior", label: "Change a habit", icon: Brain },
      { to: "/distractions", label: "Distractions", icon: ShieldBan },
    ],
  },
  {
    title: "Reflect",
    items: [
      { to: "/coach", label: "Coach", icon: MessageCircle },
      { to: "/review/daily", label: "Journal", icon: NotebookPen },
      { to: "/review/weekly", label: "Weekly review", icon: BookOpenCheck },
      { to: "/analytics", label: "Insights", icon: BarChart3 },
      { to: "/growth", label: "Growth garden", icon: Sprout },
      { to: "/groups", label: "Groups", icon: Users },
    ],
  },
  { title: "", items: [{ to: "/settings", label: "Settings", icon: Settings }] },
];

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  const admin = useAuth((s) => s.user?.roles.includes("ADMIN") ?? false);
  const groups = admin ? [...GROUPS, { title: "Team", items: [{ to: "/admin", label: "Admin", icon: ShieldCheck }] }] : GROUPS;
  return (
    <>
      {groups.map((g, i) => (
        <div key={g.title + i} className="mb-3">
          {g.title && <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{g.title}</p>}
          {g.items.map((it) => (
            <NavLink key={it.to} to={it.to} end={it.end} onClick={onNavigate}
              className={({ isActive }) => cn("flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-muted hover:bg-surface-2 hover:text-fg",
                isActive && "bg-accent-soft text-accent-strong")}>
              <it.icon className="size-4" /> {it.label}
            </NavLink>
          ))}
        </div>
      ))}
    </>
  );
}

function NotificationsBell() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data } = useQuery({ queryKey: ["notifications"], queryFn: () => http.get<AppNotification[]>("/notifications", { limit: 20 }), refetchInterval: 60_000 });
  const unread = (data ?? []).filter((n) => !n.read).length;
  const readAll = useMutation({ mutationFn: () => http.post("/notifications/read-all"), onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }) });
  return (
    <DropdownMenu.Root onOpenChange={(o) => o && unread > 0 && readAll.mutate()}>
      <DropdownMenu.Trigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications${unread ? `, ${unread} new` : ""}`}>
          <Bell />
          {unread > 0 && <span className="absolute right-1.5 top-1.5 size-2.5 rounded-full bg-spark" />}
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 max-h-96 w-80 overflow-y-auto rounded-2xl border bg-surface p-2 shadow-xl">
          {(data ?? []).length === 0 && <p className="p-4 text-center text-sm text-muted">Nothing here. Reminders only arrive when they help.</p>}
          {(data ?? []).map((n) => (
            <DropdownMenu.Item key={n.id} onSelect={() => n.link && navigate(n.link)}
              className={cn("cursor-pointer rounded-xl p-3 outline-none hover:bg-surface-2", !n.read && "bg-accent-soft")}>
              <p className="text-sm font-semibold">{n.title}</p>
              {n.body && <p className="text-sm text-muted">{n.body}</p>}
              <p className="mt-1 text-xs text-muted">{timeAgo(n.createdAt)}</p>
            </DropdownMenu.Item>
          ))}
          <Link to="/settings/notifications" className="block p-2 text-center text-xs text-muted underline">Notification settings</Link>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Thin banner while a focus session is live (hidden on the focus screen itself). */
function LiveFocusBanner() {
  const { pathname } = useLocation();
  const { data } = useQuery({ queryKey: ["focus", "current"], queryFn: () => http.get<FocusSession | null>("/focus/current"), refetchInterval: 30_000 });
  const now = useNow(1000);
  if (!data || pathname.startsWith("/focus")) return null;
  const drift = data.serverNow ? now - new Date(data.serverNow).getTime() : 0;
  const elapsed = (data.elapsedSeconds ?? 0) + (data.status === "RUNNING" ? Math.max(0, drift / 1000) : 0);
  const shown = data.plannedSeconds ? Math.max(0, data.plannedSeconds - elapsed) : elapsed;
  return (
    <Link to="/focus" className="flex items-center justify-center gap-2 bg-accent px-4 py-1.5 text-sm font-medium text-accent-fg">
      <Timer className="size-4" /> {data.status === "PAUSED" ? "Paused" : "Focusing"}: {data.intention} · <span className="tabular">{hms(shown)}</span>
    </Link>
  );
}

export function applyTheme(theme: "system" | "light" | "dark") {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  try {
    localStorage.setItem("momentum.theme", theme);
  } catch {
    /* ignore */
  }
}

export function AppShell() {
  const clear = useAuth((s) => s.clear);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const [menu, setMenu] = useState(false);
  const toggleTheme = () => {
    applyTheme(dark ? "light" : "dark");
    setDark(!dark);
  };
  const logout = async () => {
    try {
      await http.post("/auth/logout");
    } finally {
      clear();
      qc.clear();
      navigate("/login");
    }
  };
  const bottom: Item[] = [
    { to: "/today", label: "Today", icon: Home },
    { to: "/planner", label: "Plan", icon: CalendarDays },
    { to: "/focus", label: "Focus", icon: Timer },
    { to: "/habits", label: "Habits", icon: Repeat },
  ];
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:p-2">Skip to content</a>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r bg-surface px-3 py-4 lg:flex">
        <Logo to="/today" className="mb-5 px-2" />
        <nav aria-label="Main"><NavItems /></nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <LiveFocusBanner />
        <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b bg-surface/90 px-4 backdrop-blur">
          <Logo to="/today" className="lg:hidden" />
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label={dark ? "Light mode" : "Dark mode"}>{dark ? <Sun /> : <Moon />}</Button>
            <NotificationsBell />
            <Button variant="ghost" size="icon" onClick={logout} aria-label="Sign out"><LogOut /></Button>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-5 lg:pb-10"><Outlet /></main>
      </div>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 flex border-t bg-surface lg:hidden" aria-label="Quick">
        {bottom.map((l) => (
          <NavLink key={l.to} to={l.to} className={({ isActive }) => cn("flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-muted",
            isActive && "text-accent-strong")}>
            <l.icon className="size-5" /> {l.label}
          </NavLink>
        ))}
        <button onClick={() => setMenu(true)} className="flex flex-1 cursor-pointer flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-muted">
          <Menu className="size-5" /> More
        </button>
      </nav>
      {menu && (
        <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMenu(false)}>
          <div className="absolute inset-y-0 right-0 w-72 overflow-y-auto bg-surface p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex justify-end"><Button variant="ghost" size="icon" onClick={() => setMenu(false)} aria-label="Close menu"><X /></Button></div>
            <NavItems onNavigate={() => setMenu(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
