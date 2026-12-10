import { useState } from "react";
import { Link } from "react-router-dom";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { CalendarClock, Check, CornerDownRight, MoreHorizontal, Moon, Sprout, Undo2, Pencil, CloudOff } from "lucide-react";
import type { Habit, HabitLogStatus } from "@/lib/types";
import { shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { STATUS_META, statusLabel, useLogHabit, type LogTarget } from "./habitUi";
import { Celebrate } from "./Celebrate";

export const CELEBRATE: HabitLogStatus[] = ["DONE", "PARTIAL"];

export function Last7({ h, className }: { h: Habit; className?: string }) {
  if (!h.last7) return null;
  return (
    <div className={cn("flex items-center gap-1", className)} aria-label="Last 7 days">
      {h.last7.map((d) => (
        <span
          key={d.date}
          title={`${shortDate(d.date)}: ${statusLabel(d.status, h.kind)}`}
          className={cn("size-2.5 rounded-full", d.status ? STATUS_META[d.status].cell : "border border-border bg-surface-2")}
        />
      ))}
      <span className="sr-only">{h.last7.map((d) => `${shortDate(d.date)} ${statusLabel(d.status, h.kind)}`).join(", ")}</span>
    </div>
  );
}

/** "After I …" line: the anchor habit if stacked, otherwise the cue the user wrote. */
export function anchorText(h: Habit): string | null {
  if (h.stackAfterTitle) return `After ${h.stackAfterTitle.replace(/^after\s+/i, "")}`;
  return h.cue || null;
}

const item = "flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm outline-none data-[highlighted]:bg-surface-2";

/**
 * One habit, one tap. The big circle logs it as done (the reward is immediate: a small burst and the server's
 * "vote" message - Atomic Habits ch. 15). The small version is the second button (two-minute rule, ch. 13). Everything
 * else (rest day, missed, move, undo) lives in the "more" menu so the row stays calm.
 */
export function HabitCheckRow({ h, date, onOpen }: { h: Habit; date: string; onOpen: (t: LogTarget) => void }) {
  const { log, remove, pending } = useLogHabit();
  const [burst, setBurst] = useState(0);
  const reduce = h.kind === "REDUCE";
  const base: Omit<LogTarget, "status"> = { habitId: h.id, title: h.title, kind: h.kind, minimumAction: h.minimumAction, date };
  const busy = pending !== null;
  const status = h.todayStatus ?? null;
  const kept = !!status && CELEBRATE.includes(status);
  const quick = (s: HabitLogStatus) =>
    log(h.id, { date, status: s }, h.identityStatement)
      .then(() => CELEBRATE.includes(s) && setBurst((b) => b + 1))
      .catch(() => undefined);
  const anchor = anchorText(h);

  return (
    <li className={cn("flex items-center gap-3 rounded-2xl border border-border bg-surface px-3 py-2.5 transition-colors", kept && "bg-success-soft/40")}>
      <button
        type="button"
        disabled={busy}
        onClick={() => (status ? onOpen({ ...base, status, existing: true }) : quick("DONE"))}
        aria-label={status ? `${h.title}: ${statusLabel(status, h.kind)}. Change` : `${reduce ? "Kept" : "Done"}: ${h.title}`}
        className={cn(
          "relative flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 transition-colors disabled:cursor-wait",
          status ? cn("border-transparent text-white", STATUS_META[status].cell) : "border-border text-transparent hover:border-success hover:text-success",
        )}
      >
        <Check className="size-5" strokeWidth={3} />
        {burst > 0 && <Celebrate key={burst} tone={status === "PARTIAL" ? "spark" : "success"} />}
      </button>

      <div className="min-w-0 flex-1">
        {anchor && (
          <p className="flex items-center gap-1 truncate text-xs text-muted">
            <CornerDownRight className="size-3 shrink-0" aria-hidden /> {anchor}
          </p>
        )}
        <Link to={`/habits/${h.id}`} className={cn("block truncate font-medium hover:underline", kept && "text-muted")}>
          {h.title}
        </Link>
        {status ? (
          <p className={cn("text-xs font-medium", STATUS_META[status].text)}>{statusLabel(status, h.kind)}</p>
        ) : h.missedYesterday ? (
          <p className="truncate text-xs font-medium text-accent-strong" title={h.recoveryPlan ?? undefined}>
            {reduce ? "Fresh start today - one day doesn't undo your progress" : `Never miss twice${h.minimumAction ? ` - even "${h.minimumAction}" counts` : " - today gets you back on track"}`}
          </p>
        ) : (
          !reduce && h.minimumAction && <p className="truncate text-xs text-muted">Tiny version: {h.minimumAction}</p>
        )}
      </div>

      <Last7 h={h} className="hidden md:flex" />

      {!status && !reduce && h.minimumAction && (
        <Button size="sm" variant="secondary" loading={pending === h.id + "PARTIAL"} disabled={busy} onClick={() => quick("PARTIAL")} title={h.minimumAction}>
          <Sprout aria-hidden /> <span className="hidden sm:inline">Tiny</span>
        </Button>
      )}

      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button size="icon-sm" variant="ghost" aria-label={`More options for ${h.title}`} disabled={busy}>
            <MoreHorizontal />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={4} className="z-50 w-52 rounded-2xl border bg-surface p-1.5 shadow-xl">
            {status ? (
              <>
                <DropdownMenu.Item className={item} onSelect={() => onOpen({ ...base, status, existing: true })}>
                  <Pencil className="size-4" /> Change today's log
                </DropdownMenu.Item>
                <DropdownMenu.Item className={item} onSelect={() => void remove(h.id, date).catch(() => undefined)}>
                  <Undo2 className="size-4" /> Undo
                </DropdownMenu.Item>
              </>
            ) : (
              <>
                {reduce && (
                  <DropdownMenu.Item className={item} onSelect={() => onOpen({ ...base, status: "SLIP" })}>
                    <CloudOff className="size-4" /> I slipped
                  </DropdownMenu.Item>
                )}
                <DropdownMenu.Item className={item} onSelect={() => void quick("SKIPPED")}>
                  <Moon className="size-4" /> Planned rest day
                </DropdownMenu.Item>
                <DropdownMenu.Item className={item} onSelect={() => onOpen({ ...base, status: "RESCHEDULED" })}>
                  <CalendarClock className="size-4" /> Move to another day
                </DropdownMenu.Item>
                <DropdownMenu.Item className={item} onSelect={() => onOpen({ ...base, status: "MISSED" })}>
                  <span className="size-4" aria-hidden /> Didn't happen…
                </DropdownMenu.Item>
              </>
            )}
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            <DropdownMenu.Item className={item} asChild>
              <Link to={`/habits/${h.id}`}>Open habit</Link>
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </li>
  );
}

/** Time-of-day buckets so habits appear next to the moment they belong to (Atomic Habits ch. 5: time + location). */
export function dayPart(h: Habit): "morning" | "afternoon" | "evening" | "anytime" {
  const m = h.preferredMinute;
  if (m == null) {
    const c = `${h.cue ?? ""} ${h.stackAfterTitle ?? ""}`.toLowerCase();
    if (/morning|wake|breakfast|coffee|tea|fajr/.test(c)) return "morning";
    if (/lunch|afternoon|work|office|come home|zuhr|asr/.test(c)) return "afternoon";
    if (/evening|night|dinner|bed|sleep|alarm|isha|maghrib/.test(c)) return "evening";
    return "anytime";
  }
  if (m < 12 * 60) return "morning";
  if (m < 17 * 60) return "afternoon";
  return "evening";
}

export const DAY_PARTS = [
  { key: "morning", label: "Morning" },
  { key: "afternoon", label: "Afternoon" },
  { key: "evening", label: "Evening" },
  { key: "anytime", label: "Any time" },
] as const;
