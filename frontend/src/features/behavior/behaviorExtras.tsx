import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { Check, CircleDashed, ListChecks, Plus, Trash2, Waves } from "lucide-react";
import { http } from "@/lib/api";
import type { BehaviorPlanDetail } from "@/lib/types";
import { shortDate } from "@/lib/format";
import { useAction, useNow } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader } from "@/components/ui/misc";
import { Note } from "@/components/layout/Shared";

/** Small labelled section inside a step ("Hide the cue", "Reframe it"...). */
export function Lever({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      <p className="text-xs font-semibold uppercase tracking-wide text-accent-strong">{title}</p>
      {children}
    </div>
  );
}

// ------------------------------------------------------------------ levers overview

const LEVERS: { key: "hideCue" | "reframe" | "frictionUp" | "frictionDown" | "consequence"; title: string; step: number; what: string }[] = [
  { key: "hideCue", title: "Hide the cue", step: 2, what: "see the trigger less" },
  { key: "reframe", title: "Reframe it", step: 4, what: "see what it really costs" },
  { key: "frictionUp", title: "Make it harder", step: 6, what: "add a few seconds of effort" },
  { key: "frictionDown", title: "Make the better option easier", step: 5, what: "keep the alternative within reach" },
  { key: "consequence", title: "Add a consequence", step: 6, what: "optional - e.g. tell a friend" },
];

export function LeversCard({ plan, onOpenStep }: { plan: BehaviorPlanDetail; onOpenStep: (step: number) => void }) {
  const filled = LEVERS.filter((l) => !!plan[l.key]).length;
  return (
    <Card>
      <CardHeader title="Your levers" description={`${filled} of ${LEVERS.length} filled in. Pulling more than one usually works better than willpower alone.`} />
      <ul className="space-y-1.5 p-5 pt-3">
        {LEVERS.map((l) => {
          const v = plan[l.key];
          return (
            <li key={l.key}>
              <button
                type="button"
                onClick={() => onOpenStep(l.step)}
                className="flex w-full cursor-pointer items-start gap-3 rounded-2xl px-3 py-2 text-left transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"
              >
                {v ? (
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                    <Check className="size-3" aria-hidden />
                  </span>
                ) : (
                  <CircleDashed className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
                )}
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{l.title}</span>
                  <span className="block truncate text-xs text-muted">{v ?? `${l.what} - step ${l.step}`}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// ------------------------------------------------------------------ one-time actions (commitment devices)

const SUGGESTIONS = [
  "Log out of the site on every device",
  "Move the app off the home screen",
  "Turn off notifications for it",
  "Charge the phone outside the bedroom",
];

export function ActionsCard({ plan }: { plan: BehaviorPlanDetail }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const put = (d: BehaviorPlanDetail) => {
    qc.setQueryData(["behavior", "plan", plan.id], d);
  };
  const add = useAction((description: string) => http.post<BehaviorPlanDetail>(`/behavior/plans/${plan.id}/actions`, { description }), {
    onSuccess: (d, v) => {
      put(d);
      if (v === text.trim()) setText("");
    },
  });
  const toggle = useAction((a: { id: string; done: boolean }) => http.post<BehaviorPlanDetail>(`/behavior/actions/${a.id}/done`, { done: a.done }), {
    success: (d) => (d.actions.every((a) => a.doneAt) && d.actions.length > 0 ? "All one-time actions done - nice work." : undefined),
    onSuccess: put,
  });
  const del = useAction((id: string) => http.del<BehaviorPlanDetail>(`/behavior/actions/${id}`), { onSuccess: put });

  const have = new Set(plan.actions.map((a) => a.description.trim().toLowerCase()));
  const chips = SUGGESTIONS.filter((s) => !have.has(s.toLowerCase()));
  const done = plan.actions.filter((a) => a.doneAt).length;

  return (
    <Card>
      <CardHeader
        title="One-time actions"
        description="A single decision now that removes many future temptations. Do each once, then tick it."
        action={plan.actions.length > 0 ? <span className="text-sm tabular text-muted">{done} / {plan.actions.length}</span> : undefined}
      />
      <div className="space-y-4 p-5 pt-3">
        {plan.actions.length === 0 ? (
          <p className="text-sm text-muted">Nothing here yet. Tap a suggestion or write your own.</p>
        ) : (
          <ul className="space-y-2">
            {plan.actions.map((a) => {
              const isDone = !!a.doneAt;
              return (
                <li key={a.id} className="flex items-center gap-2 rounded-2xl bg-surface-2 px-2 py-1.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isDone}
                    disabled={toggle.isPending}
                    onClick={() => toggle.mutate({ id: a.id, done: !isDone })}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-1 py-1 text-left text-sm focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-wait"
                  >
                    <span
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                        isDone ? "border-success bg-success text-accent-fg" : "border-border bg-surface",
                      )}
                    >
                      {isDone && <Check className="size-3.5" aria-hidden />}
                    </span>
                    <span className="min-w-0">
                      <span className={cn("block", isDone && "text-muted line-through")}>{a.description}</span>
                      {isDone && a.doneAt && <span className="block text-[11px] text-muted">done {shortDate(a.doneAt.slice(0, 10))}</span>}
                    </span>
                  </button>
                  <Button size="icon-sm" variant="ghost" aria-label={`Remove ${a.description}`} disabled={del.isPending} onClick={() => del.mutate(a.id)}>
                    <Trash2 aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {chips.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted">Ideas - tap to add</p>
            <div className="flex flex-wrap gap-2">
              {chips.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={add.isPending}
                  onClick={() => add.mutate(s)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-surface-2 px-3 py-1.5 text-sm text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60"
                >
                  <Plus className="size-3.5" aria-hidden /> {s}
                </button>
              ))}
            </div>
          </div>
        )}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) add.mutate(text.trim());
          }}
        >
          <Input aria-label="New one-time action" maxLength={200} placeholder="e.g. Unsubscribe from the shopping emails" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" variant="outline" loading={add.isPending} disabled={!text.trim()}>
            <ListChecks aria-hidden /> Add
          </Button>
        </form>
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ ride the urge (client-side display timer)

export const URGE_SECONDS = 90;
const R = 52;
const CIRC = 2 * Math.PI * R;
const BREATH = 10; // seconds per breath: 4 in, 6 out

/**
 * A calm 90-second countdown with a breathing ring. Display only - nothing is recorded until the user taps a button.
 * `startedAt` is a Date.now() timestamp.
 */
export function RideTheUrge({ startedAt, onPassed, onGaveIn, onStop, busy }: { startedAt: number; onPassed: () => void; onGaveIn: () => void; onStop: () => void; busy: boolean }) {
  const now = useNow(250);
  const reduce = useReducedMotion();
  const elapsed = Math.max(0, (now - startedAt) / 1000);
  const left = Math.max(0, Math.ceil(URGE_SECONDS - elapsed));
  const finished = left === 0;
  const inBreath = elapsed % BREATH < 4;

  return (
    <div className="space-y-4 rounded-3xl bg-info-soft p-4 text-center">
      <div className="relative mx-auto size-44">
        <svg viewBox="0 0 120 120" className="absolute inset-0 size-full -rotate-90" aria-hidden>
          <circle cx="60" cy="60" r={R} fill="none" stroke="var(--border)" strokeWidth={5} />
          <circle
            cx="60"
            cy="60"
            r={R}
            fill="none"
            stroke="var(--info)"
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * Math.min(1, elapsed / URGE_SECONDS)}
            style={{ transition: "stroke-dashoffset 250ms linear" }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          {reduce ? (
            <span className="size-24 rounded-full bg-surface/70" aria-hidden />
          ) : (
            <motion.span
              className="size-24 rounded-full bg-surface/70"
              aria-hidden
              animate={{ scale: [0.7, 1, 0.7] }}
              transition={{ duration: BREATH, times: [0, 0.4, 1], ease: "easeInOut", repeat: Infinity }}
            />
          )}
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl font-semibold tabular text-fg" aria-live="off">
            {finished ? "0" : left}
          </span>
          <span className="text-xs text-muted">{finished ? "seconds - done" : "seconds"}</span>
        </div>
      </div>
      <p className="text-sm font-medium text-fg" aria-live="polite">
        {finished ? "Ninety seconds. How strong is it now?" : inBreath ? "Breathe in..." : "...and slowly out"}
      </p>
      <p className="text-[13px] text-muted">
        Urges rise, peak and fade like a wave - usually within a few minutes. You don't have to fight it, just notice it and let it pass.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="accent" loading={busy} disabled={busy} onClick={onPassed}>
          <Waves aria-hidden /> It passed
        </Button>
        <Button variant="outline" disabled={busy} onClick={onGaveIn}>
          I gave in
        </Button>
        <Button variant="ghost" disabled={busy} onClick={onStop}>
          Stop timer
        </Button>
      </div>
      <Note className="text-center">The timer runs only on this screen; nothing is saved until you choose.</Note>
    </div>
  );
}
