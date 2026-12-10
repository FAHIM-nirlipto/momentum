import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Gauge, Lightbulb } from "lucide-react";
import { http } from "@/lib/api";
import type { HabitDetail } from "@/lib/types";
import { shortDate } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, ProgressBar } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";
import { missReasonLabel } from "./habitUi";

// ------------------------------------------------------------------ strength curve (display of the server's model)

const W = 320;
const H = 150;
const PL = 34; // left padding (y labels)
const PB = 22; // bottom padding (x labels)
const PT = 8;
const PR = 10;
const MAX_R = 100;

const curve = (r: number) => 1 - Math.exp(-r / 22);
const sx = (r: number) => PL + (r / MAX_R) * (W - PL - PR);
const sy = (v: number) => PT + (1 - v) * (H - PT - PB);

function StrengthCurve({ reps }: { reps: number }) {
  const pts: string[] = [];
  for (let r = 0; r <= MAX_R; r += 2) pts.push(`${sx(r).toFixed(1)},${sy(curve(r)).toFixed(1)}`);
  const at = Math.min(reps, MAX_R);
  const mx = sx(at);
  const my = sy(curve(at));
  const area = `${sx(0)},${sy(0)} ${pts.join(" ")} ${sx(MAX_R)},${sy(0)}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Model curve of habit strength by repetitions. You are at ${reps} repetitions.`}>
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line x1={PL} x2={W - PR} y1={sy(v)} y2={sy(v)} stroke="var(--border)" strokeWidth={1} />
          <text x={PL - 6} y={sy(v) + 3.5} textAnchor="end" fontSize={10} fill="var(--muted)">
            {v * 100}%
          </text>
        </g>
      ))}
      <line x1={sx(66)} x2={sx(66)} y1={PT} y2={sy(0)} stroke="var(--muted)" strokeDasharray="3 4" strokeWidth={1} opacity={0.6} />
      {[0, 22, 66, 100].map((r) => (
        <text key={r} x={sx(r)} y={H - 6} textAnchor="middle" fontSize={10} fill="var(--muted)">
          {r}
        </text>
      ))}
      <polygon points={area} fill={chart(0)} opacity={0.1} />
      <polyline points={pts.join(" ")} fill="none" stroke={chart(0)} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <line x1={mx} x2={mx} y1={my} y2={sy(0)} stroke="var(--spark)" strokeWidth={1.5} strokeDasharray="2 3" />
      <circle cx={mx} cy={my} r={6} fill="var(--spark)" stroke="var(--surface)" strokeWidth={2} />
    </svg>
  );
}

// ------------------------------------------------------------------ automaticity check

const STATEMENTS = [
  "I do it automatically.",
  "I do it without having to consciously remember.",
  "I do it without thinking.",
  "I start doing it before I realise I'm doing it.",
];

function AutomaticityDialog({ habitId, title, open, onOpenChange }: { habitId: string; title: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<(number | null)[]>([null, null, null, null]);
  useEffect(() => {
    if (open) setAnswers([null, null, null, null]);
  }, [open]);

  const save = useAction(() => http.post<HabitDetail>(`/habits/${habitId}/automaticity`, { answers }), {
    invalidate: [["habits"]],
    success: (d) => d.message ?? "Check saved",
    onSuccess: (d) => {
      qc.setQueryData(["habit", habitId], d);
      onOpenChange(false);
    },
  });
  const complete = answers.every((a) => a !== null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>How automatic does it feel?</DialogTitle>
          <DialogDescription>
            Thinking about "{title}" lately, how much do you agree? 1 = not at all, 7 = completely. There are no right answers.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5 overflow-y-auto px-5 pb-5">
          {STATEMENTS.map((s, i) => (
            <fieldset key={s} className="space-y-2">
              <legend className="text-sm font-medium">{s}</legend>
              <div className="grid grid-cols-7 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7].map((n) => {
                  const on = answers[i] === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={on}
                      aria-label={`${s} ${n} of 7`}
                      onClick={() => setAnswers((a) => a.map((v, j) => (j === i ? n : v)))}
                      className={cn(
                        "h-10 cursor-pointer rounded-xl text-sm font-semibold tabular transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                        on ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted hover:text-fg",
                      )}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-between text-[11px] text-muted" aria-hidden>
                <span>Disagree</span>
                <span>Agree</span>
              </div>
            </fieldset>
          ))}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="accent" disabled={!complete} loading={save.isPending} onClick={() => save.mutate()}>
              Save check
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ cards

export function StrengthCard({ h }: { h: HabitDetail }) {
  const [open, setOpen] = useState(false);
  const checks = h.automaticityChecks.map((c) => ({ ...c, score: Number(c.score), date: c.checkedAt.slice(0, 10) }));
  const latest = checks[checks.length - 1];

  return (
    <Card>
      <CardHeader
        title="Habit strength"
        description="Each repetition in the same context makes it a little more automatic - fast at first, then levelling off."
      />
      <div className="space-y-5 p-5 pt-3">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-[180px_1fr] sm:items-center">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-1">
            <div className="rounded-2xl bg-surface-2 p-3">
              <dt className="text-xs font-medium text-muted">Repetitions</dt>
              <dd className="font-display text-2xl font-semibold tabular">{h.repetitions}</dd>
              <dd className="text-[11px] text-muted">done + small version, all time</dd>
            </div>
            <div className="rounded-2xl bg-surface-2 p-3">
              <dt className="text-xs font-medium text-muted">Model estimate</dt>
              <dd className="font-display text-2xl font-semibold tabular">{h.strengthModel}%</dd>
              <dd className="text-[11px] text-muted">a curve, not a measurement</dd>
            </div>
          </dl>
          <div>
            <StrengthCurve reps={h.repetitions} />
            <p className="mt-1 text-center text-[11px] text-muted">repetitions (dot = you{h.repetitions > MAX_R ? `, ${h.repetitions} - past the chart` : ""})</p>
          </div>
        </div>
        <Note>
          A model based on research where habits typically levelled off after about 66 days (range 18-254) - your own check below matters more.
        </Note>

        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold">Your own check</p>
              <p className="text-[13px] text-muted">
                {latest
                  ? `Last: ${latest.score.toFixed(1)} of 7 on ${shortDate(latest.date)} (after ${latest.repetitions} repetitions).`
                  : "Four quick statements, rated 1-7. Repeat it every few weeks to see the change."}
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
              <Gauge aria-hidden /> How automatic does it feel?
            </Button>
          </div>
          {checks.length >= 2 && (
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={checks} margin={{ left: -20, right: 8, top: 6 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="date" tickFormatter={(d: string) => shortDate(d)} minTickGap={20} {...chartAxis} />
                  <YAxis domain={[1, 7]} ticks={[1, 4, 7]} {...chartAxis} />
                  <Tooltip
                    {...chartTooltip}
                    labelFormatter={(d) => shortDate(String(d))}
                    formatter={(v: number, _n, p) => [`${Number(v).toFixed(1)} of 7 (${(p.payload as { repetitions: number }).repetitions} reps)`, "Feels automatic"]}
                  />
                  <Line type="monotone" dataKey="score" stroke={chart(2)} strokeWidth={2.5} dot={{ r: 4, fill: chart(2) }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          {checks.length > 0 && (
            <ul className="space-y-1.5 text-sm">
              {[...checks].reverse().slice(0, 5).map((c) => (
                <li key={c.checkedAt} className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3 py-2">
                  <span className="text-muted">{shortDate(c.date)}</span>
                  <span className="text-xs text-muted">{c.repetitions} reps</span>
                  <span className="font-semibold tabular">{c.score.toFixed(1)} / 7</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <AutomaticityDialog habitId={h.id} title={h.title} open={open} onOpenChange={setOpen} />
    </Card>
  );
}

export function SlipReasonsCard({ h }: { h: HabitDetail }) {
  const max = Math.max(1, ...h.missReasons.map((r) => r.count));
  return (
    <Card>
      <CardHeader title="Why it slips" description="Reasons you picked on missed or slipped days, last 30 days." />
      <div className="space-y-4 p-5 pt-3">
        {h.missReasons.length === 0 ? (
          <p className="text-sm text-muted">
            Nothing here yet. When a day doesn't happen, picking what got in the way (it's optional) helps you see whether the reminder, the size or the timing needs a tweak.
          </p>
        ) : (
          <ul className="space-y-3">
            {h.missReasons.map((r) => (
              <li key={r.reason}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span>{missReasonLabel(r.reason)}</span>
                  <span className="tabular text-muted">{r.count}</span>
                </div>
                <ProgressBar value={(r.count / max) * 100} className="mt-1.5" label={`${missReasonLabel(r.reason)}: ${r.count}`} />
              </li>
            ))}
          </ul>
        )}
        {h.troubleshoot && (
          <div className="flex gap-3 rounded-2xl bg-accent-soft px-4 py-3 text-sm">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent-strong" aria-hidden />
            <div>
              <p className="font-semibold text-accent-strong">One thing to try</p>
              <p className="mt-0.5 text-fg">{h.troubleshoot}</p>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
