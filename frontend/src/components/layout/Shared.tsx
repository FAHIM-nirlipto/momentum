import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/** Product name (white-label: VITE_APP_NAME). */
export const APP_NAME = (import.meta.env.VITE_APP_NAME as string | undefined) ?? "MOMENTUM";
export const TAGLINE = (import.meta.env.VITE_APP_TAGLINE as string | undefined) ?? "Own your attention. Build your future.";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("size-8", className)}>
      <rect width="64" height="64" rx="16" className="fill-accent" />
      <path d="M14 46 L26 22 L34 36 L40 28 L50 46" fill="none" stroke="var(--spark)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="44" cy="18" r="4" className="fill-bg" />
    </svg>
  );
}

export function Logo({ className, to = "/" }: { className?: string; to?: string }) {
  return (
    <Link to={to} className={cn("flex items-center gap-2.5", className)} aria-label={`${APP_NAME} home`}>
      <LogoMark />
      <span className="font-display text-lg font-semibold tracking-tight">{APP_NAME}</span>
    </Link>
  );
}

/** A labelled number tile (keep dashboards to a handful of these). */
export function StatTile({ label, value, hint, className, icon }: { label: string; value: ReactNode; hint?: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <div className={cn("rounded-2xl border border-border bg-surface p-4", className)}>
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted [&_svg]:size-3.5">{icon}{label}</div>
      <div className="mt-1 font-display text-2xl font-semibold tabular">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
}

/** Chart colours from CSS tokens (work in light and dark mode). Use with Recharts: fill={chart(0)}. */
export function chart(i: number): string {
  return `var(--chart-${(i % 6) + 1})`;
}

/** Shared Recharts axis/tooltip styling. */
export const chartAxis = { stroke: "var(--muted)", fontSize: 11, tickLine: false, axisLine: false } as const;
export const chartTooltip = {
  contentStyle: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12, color: "var(--fg)" },
  cursor: { fill: "var(--surface-2)" },
} as const;

/** Small honest note shown under analytics (what a number does and doesn't mean). */
export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-xs leading-relaxed text-muted", className)}>{children}</p>;
}
