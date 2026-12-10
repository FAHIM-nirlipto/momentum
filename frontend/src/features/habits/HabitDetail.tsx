import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Archive, ArrowLeft, ChevronRight, Clock, Pause, Pencil, Play, ShieldCheck } from "lucide-react";
import { http } from "@/lib/api";
import type { HabitDetail as HabitDetailT, HabitLogStatus, HabitStats } from "@/lib/types";
import { addDays, daysFromMask, isoDate, minuteToTime, minutes, shortDate } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, ErrorState, PageHeader, Pill, Segmented, Skeleton } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Note, StatTile, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";
import { LogDialog, STATUS_META, StatusLegend, fetchHabits, ifThenSentence, intentionSentence, statusLabel, type LogTarget } from "./habitUi";
import { SlipReasonsCard, StrengthCard } from "./HabitStrength";
import { HabitCheckRow } from "./HabitCheckRow";

function StatsGrid({ s }: { s: HabitStats }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <StatTile label="Consistency" value={s.scheduled ? `${s.consistency}%` : "-"} hint={`${s.kept} of ${s.scheduled} scheduled days`} />
      <StatTile label="Back on track" value={s.recoveryRate === null ? "-" : `${s.recoveryRate}%`} hint={s.misses ? `${s.recoveries} of ${s.misses} misses` : "no misses"} />
      <StatTile
        className="col-span-2 sm:col-span-1"
        label="Repetitions"
        value={s.totalDone}
        hint={`each one a vote · longest run ${s.bestRun}${s.currentRun >= 2 ? `, ${s.currentRun} now` : ""}`}
      />
    </div>
  );
}

function DesignRow({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm">{value}</dd>
    </div>
  );
}

export default function HabitDetail() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["habit", id], queryFn: () => http.get<HabitDetailT>(`/habits/${id}`) });
  const list = useQuery({ queryKey: ["habits"], queryFn: fetchHabits });
  const [win, setWin] = useState<"30" | "90">("30");
  const [target, setTarget] = useState<LogTarget | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const status = useAction((s: "ACTIVE" | "PAUSED") => http.post<HabitDetailT>(`/habits/${id}/status`, { status: s }), {
    invalidate: [["habits"], ["dashboard"]],
    success: (d) => (d.status === "PAUSED" ? "Paused - your history is kept." : "Welcome back. Habit resumed."),
    onSuccess: (d) => {
      qc.setQueryData(["habit", id], d);
    },
  });
  const archive = useAction(() => http.del<HabitDetailT>(`/habits/${id}`), {
    invalidate: [["habits"], ["dashboard"]],
    success: "Habit archived",
    onSuccess: () => nav("/habits"),
  });

  const today = list.data?.date ?? isoDate();
  const todayItem = list.data?.habits.find((x) => x.id === id);
  const logMap = useMemo(() => new Map((q.data?.logs ?? []).map((l) => [l.date, l])), [q.data]);

  // 120-day heatmap: columns are weeks (Mon..Sun rows), ending with the current week.
  const cells = useMemo(() => {
    const start = addDays(today, -119);
    const d0 = new Date(start + "T00:00:00");
    const pad = (d0.getDay() + 6) % 7;
    const out: (string | null)[] = Array.from({ length: pad }, () => null);
    for (let i = 0; i < 120; i++) out.push(addDays(start, i));
    return out;
  }, [today]);

  if (q.isLoading)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16" />
        <Skeleton className="h-40" />
        <Skeleton className="h-56" />
      </div>
    );
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const h = q.data;
  const reduce = h.kind === "REDUCE";
  const s = win === "30" ? h.stats30 : h.stats90;

  function openDay(date: string) {
    const l = logMap.get(date);
    setTarget({
      habitId: h.id,
      title: h.title,
      kind: h.kind,
      minimumAction: h.minimumAction,
      date,
      status: (l?.status as HabitLogStatus) ?? "DONE",
      minutes: l?.minutes,
      note: l?.note,
      existing: !!l,
    });
  }

  const scheduleText = h.schedule === "DAILY" ? "Every day" : h.schedule === "WEEKLY_TIMES" ? `${h.timesPerWeek}x per week` : daysFromMask(h.daysMask);

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link to="/habits">
          <ArrowLeft aria-hidden /> Habits
        </Link>
      </Button>
      <PageHeader
        eyebrow={reduce ? "Reducing" : "Building"}
        title={h.title}
        description={h.identityStatement ?? undefined}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to={`/habits/${h.id}/edit`}>
                <Pencil aria-hidden /> Edit
              </Link>
            </Button>
            {h.status === "ACTIVE" ? (
              <Button variant="outline" size="sm" loading={status.isPending} onClick={() => status.mutate("PAUSED")}>
                <Pause aria-hidden /> Pause
              </Button>
            ) : (
              <Button variant="accent" size="sm" loading={status.isPending} onClick={() => status.mutate("ACTIVE")}>
                <Play aria-hidden /> {h.status === "ARCHIVED" ? "Restore" : "Resume"}
              </Button>
            )}
            {h.status !== "ARCHIVED" && (
              <Button variant="ghost" size="sm" onClick={() => setConfirmArchive(true)}>
                <Archive aria-hidden /> Archive
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap gap-2">
        <Pill className="bg-surface-2 text-muted">{scheduleText}</Pill>
        {h.status !== "ACTIVE" && <Pill className="bg-warning-soft text-warning">{h.status.toLowerCase()}</Pill>}
        {h.goalTitle && h.goalId && (
          <Link to={`/goals/${h.goalId}`}>
            <Pill className="bg-accent-soft text-accent-strong">Goal: {h.goalTitle}</Pill>
          </Link>
        )}
        {h.stackAfterTitle && <Pill className="bg-surface-2 text-muted">after {h.stackAfterTitle}</Pill>}
      </div>

      {todayItem && h.status === "ACTIVE" && (todayItem.dueToday || todayItem.todayStatus) && (
        <section aria-label="Today" className="space-y-2">
          <h2 className="text-[15px] font-semibold">Today</h2>
          <ul>
            <HabitCheckRow h={todayItem} date={today} onOpen={setTarget} />
          </ul>
        </section>
      )}

      {reduce && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="min-w-0">
            <p className="font-semibold">Behaviour plan</p>
            <p className="text-sm text-muted">
              {h.behaviorPlanId ? "Triggers, replacements and urge logs for this habit." : "Map triggers, add friction and practise a replacement."}
            </p>
          </div>
          <Button asChild variant={h.behaviorPlanId ? "outline" : "accent"}>
            <Link to={h.behaviorPlanId ? `/behavior/${h.behaviorPlanId}` : `/behavior/new?habit=${h.id}`}>
              <ShieldCheck aria-hidden /> {h.behaviorPlanId ? "Open plan" : "Create a behaviour plan"}
            </Link>
          </Button>
        </Card>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold">How it's going</h2>
          <Segmented label="Window" size="sm" value={win} onChange={setWin} options={[{ value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
        </div>
        <StatsGrid s={s} />
        <Note>Consistency counts scheduled days kept (small version = half, planned rest isn't counted against you). Streaks aren't the measure - coming back is.</Note>
      </section>

      <Card>
        <CardHeader title="Last 120 days" description="Forgot to log a day? Tap it." />
        <div className="space-y-3 p-5 pt-4">
          <div className="grid grid-flow-col grid-rows-7 justify-start gap-[3px] sm:gap-1">
            {cells.map((d, i) => {
              if (!d) return <span key={`pad${i}`} className="size-3.5 sm:size-4" aria-hidden />;
              const l = logMap.get(d);
              const future = d > today;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={future}
                  onClick={() => openDay(d)}
                  title={`${shortDate(d)}: ${statusLabel(l?.status as HabitLogStatus | undefined, h.kind)}`}
                  aria-label={`${shortDate(d)}: ${statusLabel(l?.status as HabitLogStatus | undefined, h.kind)}`}
                  className={cn(
                    "size-3.5 cursor-pointer rounded-[4px] transition-transform hover:scale-125 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-30 sm:size-4",
                    l ? STATUS_META[l.status as HabitLogStatus]?.cell : "border border-border bg-surface-2",
                    d === today && "ring-2 ring-accent ring-offset-1 ring-offset-surface",
                  )}
                />
              );
            })}
          </div>
          <StatusLegend kind={h.kind} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => openDay(addDays(today, -1))}>
              Log yesterday
            </Button>
          </div>
        </div>
      </Card>

      <Card>
          <CardHeader title="Design" />
          {!reduce && (h.cue || h.location) && (
            <p className="mx-5 mt-3 rounded-2xl bg-accent-soft px-4 py-3 text-sm font-medium text-fg">{intentionSentence(h.cue, h.title, h.location)}</p>
          )}
          <dl className="grid gap-4 p-5 pt-3 sm:grid-cols-2">
            <DesignRow label={reduce ? "When it happens" : "Cue"} value={h.cue} />
            <DesignRow label="Where" value={h.location} />
            <DesignRow label="Paired with" value={h.pairWith} />
            <DesignRow label="Now" value={h.currentBehavior} />
            <DesignRow label="Instead" value={h.desiredBehavior} />
            <DesignRow label={reduce ? "Smallest step" : "Small version"} value={h.minimumAction} />
            <DesignRow label="Full version" value={h.fullAction} />
            <DesignRow label="Environment" value={h.environment} />
            <DesignRow label="Reward" value={h.reward} />
            <DesignRow label="Why" value={h.motivation} />
            <DesignRow label="Most likely obstacle" value={h.obstacle} />
            <DesignRow label={h.obstacle ? "If-then plan" : "If I miss a day"} value={h.obstacle ? ifThenSentence(h.obstacle, h.recoveryPlan) : h.recoveryPlan} />
            <DesignRow label="Target" value={h.targetMinutes ? minutes(h.targetMinutes) : null} />
            <DesignRow label="Preferred time" value={h.preferredMinute !== null ? `${minuteToTime(h.preferredMinute)}${h.reminderEnabled ? " (reminder on)" : ""}` : null} />
            <DesignRow label="Started" value={shortDate(h.startDate)} />
          </dl>
          {!h.recoveryPlan && (
            <p className="px-5 pb-5 text-sm text-muted">
              Tip: add a recovery plan in{" "}
              <Link to={`/habits/${h.id}/edit`} className="font-semibold text-accent-strong hover:underline">
                Edit
              </Link>{" "}
              so a missed day has a clear next step.
            </p>
          )}
        </Card>

      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden /> Deeper look: habit strength, slips, weekly trend, notes
        </summary>
        <div className="mt-4 space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <StrengthCard h={h} />
        <SlipReasonsCard h={h} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Week by week" description="Last 12 weeks" />
          <div className="h-56 p-3 pt-4">
            {h.weekly.length === 0 ? (
              <p className="px-2 text-sm text-muted">No logs in the last 12 weeks yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={h.weekly} margin={{ left: -20, right: 8, top: 4 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="week" tickFormatter={(d: string) => shortDate(d)} {...chartAxis} />
                  <YAxis allowDecimals={false} {...chartAxis} />
                  <Tooltip {...chartTooltip} labelFormatter={(d) => `Week of ${shortDate(String(d))}`} />
                  <Bar dataKey="done" name={reduce ? "Kept within plan" : "Done"} stackId="w" fill={chart(0)} />
                  <Bar dataKey="partial" name="Small version" stackId="w" fill={chart(5)} />
                  <Bar dataKey="missed" name={reduce ? "Missed / slipped" : "Missed"} stackId="w" fill={chart(1)} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="What got in the way" description="Notes from missed, slipped or small-version days - common triggers show up here." />
          <div className="p-5 pt-3">
            {h.missNotes.length === 0 ? (
              <p className="text-sm text-muted">No notes yet. When a day doesn't go to plan, a few words help you spot patterns.</p>
            ) : (
              <ul className="space-y-2">
                {h.missNotes.map((n) => (
                  <li key={n.date} className="rounded-2xl bg-surface-2 px-3 py-2 text-sm">
                    <span className="text-xs text-muted">
                      {shortDate(n.date)} - {statusLabel(n.status as HabitLogStatus, h.kind)}
                    </span>
                    <p>{n.note}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Timing and stacks" />
          <div className="space-y-4 p-5 pt-3 text-sm">
            <div className="flex items-center gap-2">
              <Clock className="size-4 text-muted" aria-hidden />
              {h.bestMinute !== null ? (
                <span>
                  You usually log it done around <span className="font-semibold">{minuteToTime(h.bestMinute)}</span>.
                </span>
              ) : (
                <span className="text-muted">Log it on the day and your usual time will show here.</span>
              )}
            </div>
            {h.stackedAfter.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted">Habits stacked after this one</p>
                <ul className="mt-1 space-y-1">
                  {h.stackedAfter.map((x) => (
                    <li key={x.id}>
                      <Link to={`/habits/${x.id}`} className="hover:underline">
                        {x.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>
      </div>

        </div>
      </details>

      <LogDialog target={target} onClose={() => setTarget(null)} />
      <ConfirmDialog
        open={confirmArchive}
        onOpenChange={setConfirmArchive}
        title="Archive this habit?"
        description="It disappears from your lists, but its history is kept. Pausing is an option if you just need a break."
        confirmLabel="Archive"
        loading={archive.isPending}
        onConfirm={() => archive.mutate()}
      />
    </div>
  );
}
