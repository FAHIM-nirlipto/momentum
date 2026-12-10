import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { http, errorMessage } from "@/lib/api";
import type { HabitDetail, HabitKind, HabitLogStatus, HabitList, MissReason } from "@/lib/types";
import { addDays, dateLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Segmented, Select } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Display meta for a log status. Colours come from tokens; missed days use a soft, neutral-warm tone (never alarm red). */
export const STATUS_META: Record<HabitLogStatus, { label: string; reduceLabel?: string; cell: string; text: string }> = {
  DONE: { label: "Done", reduceLabel: "Kept within plan", cell: "bg-success", text: "text-success" },
  PARTIAL: { label: "Small version", cell: "bg-success/45", text: "text-success" },
  SKIPPED: { label: "Planned rest", cell: "bg-info/45", text: "text-info" },
  RESCHEDULED: { label: "Moved", cell: "bg-info", text: "text-info" },
  MISSED: { label: "Missed", cell: "bg-warning/70", text: "text-warning" },
  SLIP: { label: "Slipped", cell: "bg-spark", text: "text-spark" },
};

export function statusLabel(s: HabitLogStatus | null | undefined, kind: HabitKind): string {
  if (!s) return "Not logged";
  const m = STATUS_META[s];
  return kind === "REDUCE" && m.reduceLabel ? m.reduceLabel : m.label;
}

export function StatusLegend({ kind }: { kind?: HabitKind }) {
  const list: HabitLogStatus[] = kind === "BUILD" ? ["DONE", "PARTIAL", "SKIPPED", "RESCHEDULED", "MISSED"] : ["DONE", "PARTIAL", "SKIPPED", "RESCHEDULED", "MISSED", "SLIP"];
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
      {list.map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5">
          <span className={cn("size-2.5 rounded-sm", STATUS_META[s].cell)} aria-hidden />
          {statusLabel(s, kind ?? "BUILD")}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-sm border border-border bg-surface-2" aria-hidden />
        Not logged / not scheduled
      </span>
    </div>
  );
}

/** Why a day didn't happen - the server uses the most common one to suggest a fix (prompt, ability or motivation). */
export const MISS_REASONS: { value: MissReason; label: string }[] = [
  { value: "NO_PROMPT", label: "Forgot / no reminder" },
  { value: "TOO_HARD", label: "Felt too big" },
  { value: "LOW_MOTIVATION", label: "Didn't feel like it" },
  { value: "NO_TIME", label: "No time" },
  { value: "UNWELL", label: "Unwell" },
  { value: "OTHER", label: "Something else" },
];

export const missReasonLabel = (r: MissReason) => MISS_REASONS.find((m) => m.value === r)?.label ?? r;

/** Single-choice chip group (tap again to clear). */
export function ReasonChips({ value, onChange }: { value: MissReason | null; onChange: (v: MissReason | null) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="What got in the way">
      {MISS_REASONS.map((r) => {
        const on = value === r.value;
        return (
          <button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(on ? null : r.value)}
            className={cn(
              "cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
              on ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted hover:text-fg",
            )}
          >
            {r.label}
          </button>
        );
      })}
    </div>
  );
}

export function statusesFor(kind: HabitKind): HabitLogStatus[] {
  return kind === "REDUCE" ? ["DONE", "PARTIAL", "SLIP", "SKIPPED", "MISSED", "RESCHEDULED"] : ["DONE", "PARTIAL", "SKIPPED", "MISSED", "RESCHEDULED"];
}

export interface LogTarget {
  habitId: string;
  title: string;
  kind: HabitKind;
  minimumAction: string | null;
  date: string;
  status: HabitLogStatus;
  minutes?: number | null;
  note?: string | null;
  existing?: boolean;
}

/** Hook that posts a habit log and keeps the list / detail caches in sync. The server's supportive message is toasted. */
export function useLogHabit() {
  const qc = useQueryClient();
  const [pending, setPending] = useState<string | null>(null);
  async function log(
    habitId: string,
    body: { date: string; status: HabitLogStatus; minutes?: number | null; note?: string | null; rescheduledTo?: string | null; missReason?: MissReason | null },
    /** "I am someone who..." - shown as the identity this repetition is a vote for (Atomic Habits ch. 2). */
    voteFor?: string | null,
  ) {
    setPending(habitId + body.status);
    try {
      const d = await http.post<HabitDetail>(`/habits/${habitId}/logs`, body);
      qc.setQueryData(["habit", habitId], d);
      void qc.invalidateQueries({ queryKey: ["habits"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      const vote = voteFor && (body.status === "DONE" || body.status === "PARTIAL") ? `+1 vote for: ${voteFor.trim().replace(/[.\s]+$/, "")}` : undefined;
      if (d.message || vote) toast.success(d.message || "Logged", { description: vote });
      return d;
    } catch (e) {
      toast.error(errorMessage(e));
      throw e;
    } finally {
      setPending(null);
    }
  }
  async function remove(habitId: string, date: string) {
    setPending(habitId + "DELETE");
    try {
      const d = await http.del<HabitDetail>(`/habits/${habitId}/logs/${date}`);
      qc.setQueryData(["habit", habitId], d);
      void qc.invalidateQueries({ queryKey: ["habits"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Log removed");
      return d;
    } catch (e) {
      toast.error(errorMessage(e));
      throw e;
    } finally {
      setPending(null);
    }
  }
  return { log, remove, pending };
}

/** Dialog to log (or change / remove) one day of one habit, including reschedule, slip minutes and a note. */
export function LogDialog({
  target,
  onClose,
  onLogged,
}: {
  target: LogTarget | null;
  onClose: () => void;
  /** Called after a successful save with the status that was logged. */
  onLogged?: (habitId: string, status: HabitLogStatus) => void;
}) {
  const { log, remove, pending } = useLogHabit();
  const [status, setStatus] = useState<HabitLogStatus>("DONE");
  const [mins, setMins] = useState("");
  const [note, setNote] = useState("");
  const [moveTo, setMoveTo] = useState("");
  const [reason, setReason] = useState<MissReason | null>(null);

  useEffect(() => {
    if (!target) return;
    setStatus(target.status);
    setMins(target.minutes ? String(target.minutes) : "");
    setNote(target.note ?? "");
    setMoveTo(addDays(target.date, 1));
    setReason(null);
  }, [target]);

  if (!target) return null;
  const options = statusesFor(target.kind).map((s) => ({ value: s, label: statusLabel(s, target.kind) }));
  const moveOptions = Array.from({ length: 7 }, (_, i) => addDays(target.date, i + 1));
  const showMinutes = status === "SLIP" || status === "DONE" || status === "PARTIAL";
  const busy = pending !== null;
  const missing = status === "MISSED" || status === "SLIP";

  async function submit() {
    if (!target) return;
    const m = mins.trim() === "" ? null : Math.max(0, Math.min(1440, Math.round(Number(mins))));
    try {
      await log(target.habitId, {
        date: target.date,
        status,
        minutes: showMinutes ? m : null,
        note: note.trim() || null,
        rescheduledTo: status === "RESCHEDULED" ? moveTo : null,
        missReason: missing ? reason : null,
      });
      onLogged?.(target.habitId, status);
      onClose();
    } catch {
      /* toasted */
    }
  }

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>{target.title}</DialogTitle>
          <DialogDescription>{dateLabel(target.date)}{target.existing ? " - already logged, you can change it." : ""}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 overflow-y-auto px-5 pb-5">
          <Segmented label="How did it go?" value={status} onChange={setStatus} options={options} size="sm" />
          {status === "PARTIAL" && target.minimumAction && (
            <p className="rounded-2xl bg-success-soft px-3 py-2 text-sm text-success">Small version: {target.minimumAction}</p>
          )}
          {status === "SKIPPED" && <p className="text-sm text-muted">Planned rest days don't count against your consistency.</p>}
          {missing && (
            <div className="space-y-2">
              <p className="text-sm font-medium">What got in the way?</p>
              <ReasonChips value={reason} onChange={setReason} />
              <p className="text-[13px] text-muted">
                That's okay - it happens to everyone. Picking a reason is optional; over time it points to what to adjust: the reminder, the size, or the timing.
              </p>
            </div>
          )}
          {status === "RESCHEDULED" && (
            <Field label="Move it to" htmlFor="log-move">
              <Select id="log-move" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                {moveOptions.map((d) => (
                  <option key={d} value={d}>
                    {dateLabel(d)}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {showMinutes && (
            <Field label={status === "SLIP" ? "Roughly how many minutes?" : "Minutes (optional)"} htmlFor="log-min">
              <Input id="log-min" type="number" inputMode="numeric" min={0} max={1440} value={mins} onChange={(e) => setMins(e.target.value)} />
            </Field>
          )}
          <Field label="Note (optional)" htmlFor="log-note" hint={status === "MISSED" || status === "SLIP" ? "e.g. late meeting, too tired, phone was in bed" : undefined}>
            <Textarea id="log-note" maxLength={500} className="min-h-20" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div className="flex flex-wrap justify-between gap-2 pt-1">
            {target.existing ? (
              <Button
                variant="ghost"
                loading={pending === target.habitId + "DELETE"}
                disabled={busy}
                onClick={async () => {
                  try {
                    await remove(target.habitId, target.date);
                    onClose();
                  } catch {
                    /* toasted */
                  }
                }}
              >
                Clear this day
              </Button>
            ) : (
              <span />
            )}
            <Button variant="accent" loading={busy && pending !== target.habitId + "DELETE"} disabled={busy} onClick={submit}>
              Save
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);
const upperFirst = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const trimEnd = (s: string) => s.trim().replace(/[.\s]+$/, "");

/** "After I {cue}, I will {title} at {location}." - display only; missing parts show as blanks. */
export function intentionSentence(cue: string | null, title: string | null, location: string | null): string {
  const c = trimEnd(cue ?? "");
  const when = !c ? "After I ___" : /^(after|when|before|once|as soon as)\b/i.test(c) ? upperFirst(c) : `After I ${c}`;
  const what = trimEnd(title ?? "") ? lowerFirst(trimEnd(title ?? "")) : "___";
  const l = trimEnd(location ?? "");
  const where = !l ? "" : /^(at|in|on|by|near|under|outside|inside)\b/i.test(l) ? ` ${l}` : ` at ${l}`;
  return `${when}, I will ${what}${where}.`;
}

/** "If {obstacle}, then I will {plan}." - strips a leading "If ... I will" the user may have typed already. */
export function ifThenSentence(obstacle: string | null, plan: string | null): string {
  const o = trimEnd(obstacle ?? "").replace(/^if\s+/i, "");
  const p = trimEnd(plan ?? "")
    .replace(/^if [^,]*,\s*/i, "")
    .replace(/^(then\s+)?i('ll| will)\s+/i, "");
  return `If ${o ? lowerFirst(o) : "___"}, then I will ${p ? lowerFirst(p) : "___"}.`;
}

export function fetchHabits() {
  return http.get<HabitList>("/habits");
}
