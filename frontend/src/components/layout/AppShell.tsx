import { useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Bell, LogOut, Moon, Settings, ShieldCheck, Sun, Timer } from "lucide-react";
import { http } from "@/lib/api";
import { hms, timeAgo } from "@/lib/format";
import type { AppNotification, FocusSession } from "@/lib/types";
import { useAuth } from "@/stores/auth";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { Logo } from "./Shared";
import { useNow } from "@/lib/hooks";
import { AREAS, activeItem } from "./nav";
import { QuickCapture } from "./QuickCapture";
import { ScreenErrorBoundary } from "@/components/ScreenErrorBoundary";

/** Desktop sidebar: five areas; the open area shows its tools underneath, the others stay quiet. */
function SideNav() {
  const { pathname } = useLocation();
  const current = activeItem(pathname);
  return (
    <nav aria-label="Main" className="space-y-1">
      {AREAS.map((a) => {
        const open = current?.area.key === a.key;
        return (
          <div key={a.key}>
            <Link
              to={a.to}
              aria-current={open ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg",
                open && "bg-accent-soft text-accent-strong hover:bg-accent-soft hover:text-accent-strong",
              )}
            >
              <a.icon className="size-[18px]" /> {a.label}
            </Link>
            {open && a.items.length > 1 && (
              <div className="mb-2 ml-[22px] mt-1 space-y-0.5 border-l border-border pl-3">
                {a.items.map((it) => (
                  <Link
                    key={it.to}
                    to={it.to}
                    className={cn(
                      "block rounded-lg px-2.5 py-1.5 text-sm text-muted hover:text-fg",
                      current?.item.to === it.to && "font-semibold text-fg",
                    )}
                  >
                    {it.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

/** Tabs for the current area, shown above every screen except Today (keeps Today calm). */
function AreaTabs() {
  const { pathname } = useLocation();
  const current = activeItem(pathname);
  if (!current || current.area.items.length < 2 || pathname === "/today") return null;
  return (
    <div className="-mx-4 mb-5 overflow-x-auto px-4 [scrollbar-width:none]">
      <div role="tablist" aria-label={current.area.label} className="flex w-max gap-1 rounded-2xl bg-surface-2 p-1">
        {current.area.items.map((it) => {
          const on = current.item.to === it.to;
          return (
            <Link
              key={it.to}
              to={it.to}
              role="tab"
              aria-selected={on}
              className={cn(
                "inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-sm font-medium transition-colors",
                on ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg",
              )}
            >
              <it.icon className="hidden size-4 sm:block" aria-hidden /> {it.label}
            </Link>
          );
        })}
      </div>
    </div>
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

const menuItem = "flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm outline-none hover:bg-surface-2 data-[highlighted]:bg-surface-2";

/** Account menu: settings, theme, admin and sign-out live here instead of in the main navigation. */
function AccountMenu({ dark, onToggleTheme, onLogout }: { dark: boolean; onToggleTheme: () => void; onLogout: () => void }) {
  const navigate = useNavigate();
  const user = useAuth((s) => s.user);
  const admin = user?.roles.includes("ADMIN") ?? false;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" aria-label="Account menu" className="cursor-pointer rounded-full p-0.5 focus-visible:outline-2 focus-visible:outline-ring">
          <Avatar name={user?.displayName || user?.username || "?"} size="sm" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 w-60 rounded-2xl border bg-surface p-2 shadow-xl">
          <div className="px-3 pb-2 pt-1">
            <p className="truncate text-sm font-semibold">{user?.displayName || user?.username}</p>
            <p className="truncate text-xs text-muted">{user?.email}</p>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item className={menuItem} onSelect={() => navigate("/settings")}>
            <Settings className="size-4" /> Settings
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItem} onSelect={onToggleTheme}>
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />} {dark ? "Light mode" : "Dark mode"}
          </DropdownMenu.Item>
          {admin && (
            <DropdownMenu.Item className={menuItem} onSelect={() => navigate("/admin")}>
              <ShieldCheck className="size-4" /> Admin
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item className={menuItem} onSelect={onLogout}>
            <LogOut className="size-4" /> Sign out
          </DropdownMenu.Item>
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
  if (!data || pathname === "/focus") return null;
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
  const { pathname } = useLocation();
  const current = activeItem(pathname);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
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
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:p-2">Skip to content</a>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r bg-surface px-3 py-4 lg:flex">
        <Logo to="/today" className="mb-6 px-2" />
        <SideNav />
        <div className="mt-auto rounded-2xl bg-surface-2 p-3 text-xs text-muted">
          Press <kbd className="rounded border border-border bg-surface px-1.5 font-mono text-[11px] text-fg">N</kbd> anywhere to capture a thought without losing your place.
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <LiveFocusBanner />
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-surface/90 px-4 backdrop-blur">
          <Logo to="/today" className="lg:hidden" />
          <div className="ml-auto flex items-center gap-1.5">
            <QuickCapture />
            <NotificationsBell />
            <AccountMenu dark={dark} onToggleTheme={toggleTheme} onLogout={logout} />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-5 lg:pb-10">
          <AreaTabs />
          <ScreenErrorBoundary>
            <Outlet />
          </ScreenErrorBoundary>
        </main>
      </div>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 flex border-t bg-surface lg:hidden" aria-label="Main">
        {AREAS.map((a) => (
          <Link key={a.key} to={a.to} aria-current={current?.area.key === a.key ? "page" : undefined}
            className={cn("flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-muted",
              current?.area.key === a.key && "text-accent-strong")}>
            <a.icon className="size-5" /> {a.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
