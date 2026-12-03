import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarClock, Check, ChevronDown, ChevronRight, Heart, Leaf, Lightbulb, MapPin, Plus, RotateCcw, Sprout, Undo2, X } from "lucide-react";
import { http } from "@/lib/api";
import type { Habit, HabitKind, HabitLogStatus } from "@/lib/types";
import { daysFromMask, minuteToTime, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, Pill, ProgressBar, Segmented, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import { Note, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";
import { LogDialog, STATUS_META, fetchHabits, statusLabel, useLogHabit, type LogTarget } from "./habitUi";
import { Celebrate, PopIn } from "./Celebrate";

interface AnalyticsRow {
  id: string;
  title: string;
  kind: HabitKind;
  difficulty: number;
  consistency: number;
  recoveryRate: number | null;
  scheduled: number;
  bestRun: number;
}

interface HabitAnalytics {
  days: number;
  habits: AnalyticsRow[];
  best: AnalyticsRow[];
  hardest: AnalyticsRow[];
  trend: { date: string; done: number; partial: number; missed: number }[];
  missNotes: { title: string; date: string; status: string; note: string }[];
  note: string;
}

function scheduleText(h: Habit) {
  if (h.schedule === "DAILY") return "Every day";
  if (h.schedule === "WEEKLY_TIMES") return `${h.timesPerWeek ?? "?"}x per week`;
  return daysFromMask(h.daysMask);
}

function Last7({ h }: { h: Habit }) {
  if (!h.last7) return null;
  return (
    <div className="flex items-center gap-1" aria-label="Last 7 days">
      {h.last7.map((d) => (
        <span
          key={d.date}
          title={`${shortDate(d.date)}: ${statusLabel(d.status, h.kind)}`}
          className={cn("size-3 rounded-full", d.status ? STATUS_META[d.status].cell : "border border-border bg-surface-2")}
        />
      ))}
      <span className="sr-only">{h.last7.map((d) => `${shortDate(d.date)} ${statusLabel(d.status, h.kind)}`).join(", ")}</span>
    </div>
  );
}

function StatsLine({ h }: { h: Habit }) {
  const s = h.stats;
  if (!s) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      <span>
        <span className="font-semibold text-fg tabular">{s.scheduled ? `${s.consistency}%` : "-"}</span> consistency (30 d)
      </span>
      <span>
        <span className="font-semibold text-fg tabular">{s.recoveryRate === null ? "-" : `${s.recoveryRate}%`}</span> back on track
      </span>
      {s.currentRun >= 2 && <span>{s.currentRun} in a row</span>}
    </div>
  );
}

/** Where / paired-with details, shown quietly when the user set them. */
function DesignHints({ h }: { h: Habit }) {
  if (!h.location && !h.pairWith) return null;
  return (
    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
      {h.location && (
        <span className="inline-flex min-w-0 items-center gap-1">
          <MapPin className="size-3 shrink-0" aria-hidden />
          <span className="sr-only">Where: </span>
          <span className="truncate">{h.location}</span>
        </span>
      )}
      {h.pairWith && (
        <span className="inline-flex min-w-0 items-center gap-1">
          <Heart className="size-3 shrink-0" aria-hidden />
          <span className="sr-only">Paired with: </span>
          <span className="truncate">with {h.pairWith}</span>
        </span>
      )}
    </p>
  );
}

const CELEBRATE: HabitLogStatus[] = ["DONE", "PARTIAL"];

function TodayRow({
  h,
  date,
  onOpen,
  burst,
  onCelebrate,
}: {
  h: Habit;
  date: string;
  onOpen: (t: LogTarget) => void;
  /** Changes each time this habit should play the celebration (0 = none). */
  burst: number;
  onCelebrate: (id: string) => void;
}) {
  const { log, remove, pending } = useLogHabit();
  const reduce = h.kind === "REDUCE";
  const base: Omit<LogTarget, "status"> = { habitId: h.id, title: h.title, kind: h.kind, minimumAction: h.minimumAction, date };
  const quick = (status: HabitLogStatus) =>
    log(h.id, { date, status })
      .then(() => {
        if (CELEBRATE.includes(status)) onCelebrate(h.id);
      })
      .catch(() => undefined);
  const busy = pending !== null;
  const celebrating = burst > 0 && !!h.todayStatus && CELEBRATE.includes(h.todayStatus);

  return (
    <li className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {h.stackAfterTitle && <p className="text-xs text-muted">after {h.stackAfterTitle}</p>}
          <Link to={`/habits/${h.id}`} className="font-semibold hover:underline">
            {h.title}
          </Link>
          {h.cue && <p className="mt-0.5 text-sm text-muted">{h.cue}</p>}
          <DesignHints h={h} />
        </div>
        <Last7 h={h} />
      </div>

      {h.missedYesterday && !h.todayStatus && (
        <p className="mt-3 rounded-2xl bg-accent-soft px-3 py-2 text-sm text-accent-strong">
          Yesterday didn't happen - that's normal. Today is a good day to get back on track
          {h.recoveryPlan ? `: ${h.recoveryPlan}` : h.minimumAction ? `. Even the small version counts: ${h.minimumAction}` : "."}
        </p>
      )}

      {h.todayStatus ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className={cn("inline-flex items-center gap-1.5 text-sm font-medium", STATUS_META[h.todayStatus].text)}>
            <span className="relative inline-flex">
              <Check className="size-4" aria-hidden />
              {celebrating && <Celebrate key={burst} tone={h.todayStatus === "PARTIAL" ? "spark" : "success"} />}
            </span>
            <PopIn key={burst} play={celebrating}>
              {statusLabel(h.todayStatus, h.kind)}
            </PopIn>
          </span>
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => onOpen({ ...base, status: h.todayStatus!, existing: true })}>
              Change
            </Button>
            <Button size="sm" variant="ghost" loading={pending === h.id + "DELETE"} disabled={busy} onClick={() => remove(h.id, date).catch(() => undefined)}>
              <Undo2 aria-hidden /> Undo
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="accent" loading={pending === h.id + "DONE"} disabled={busy} onClick={() => quick("DONE")}>
            <Check aria-hidden /> {reduce ? "Kept within plan" : "Done"}
          </Button>
          {reduce ? (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onOpen({ ...base, status: "SLIP" })}>
              Slipped
            </Button>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              loading={pending === h.id + "PARTIAL"}
              disabled={busy}
              title={h.minimumAction ?? undefined}
              onClick={() => quick("PARTIAL")}
            >
              <Sprout aria-hidden /> Small version
            </Button>
          )}
          <Button size="sm" variant="ghost" loading={pending === h.id + "SKIPPED"} disabled={busy} onClick={() => quick("SKIPPED")}>
            Rest day
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => onOpen({ ...base, status: "MISSED" })}>
            Missed
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => onOpen({ ...base, status: "RESCHEDULED" })}>
            <CalendarClock aria-hidden /> Move
          </Button>
        </div>
      )}
      {!reduce && h.minimumAction && !h.todayStatus && <p className="mt-2 text-xs text-muted">Small version: {h.minimumAction}</p>}
    </li>
  );
}

function HabitCard({ h }: { h: Habit }) {
  return (
    <Link to={`/habits/${h.id}`} className="block rounded-2xl border border-border bg-surface p-4 transition-colors hover:bg-surface-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{h.title}</p>
          <p className="mt-0.5 text-xs text-muted">
            {scheduleText(h)}
            {h.preferredMinute !== null ? ` - ${minuteToTime(h.preferredMinute)}` : ""}
            {h.goalTitle ? ` - ${h.goalTitle}` : ""}
          </p>
          <DesignHints h={h} />
        </div>
        <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
      </div>
      <div className="mt-3 space-y-2">
        <Last7 h={h} />
        <StatsLine h={h} />
      </div>
    </Link>
  );
}

function HabitsTab() {
  const q = useQuery({ queryKey: ["habits"], queryFn: fetchHabits });
  const [target, setTarget] = useState<LogTarget | null>(null);
  const [showPaused, setShowPaused] = useState(false);
  const [burst, setBurst] = useState<{ id: string; n: number } | null>(null);
  const [hintHidden, setHintHidden] = useState(false);
  const celebrate = (id: string) => setBurst((b) => ({ id, n: (b?.n ?? 0) + 1 }));

  if (q.isLoading)
    return (
      <div className="space-y-4">
        <Skeleton className="h-32" />
        <Skeleton className="h-48" />
      </div>
    );
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const { habits, date, dueToday, doneToday, capHint } = q.data;
  if (habits.length === 0)
    return (
      <Card>
        <EmptyState
          icon={<Leaf />}
          title="No habits yet"
          description="Start with one small habit tied to something you already do every day. You can add more once it feels easy."
          action={
            <Button asChild variant="accent">
              <Link to="/habits/new">
                <Plus aria-hidden /> Design a habit
              </Link>
            </Button>
          }
        />
      </Card>
    );

  const active = habits.filter((h) => h.status === "ACTIVE");
  const paused = habits.filter((h) => h.status === "PAUSED");
  const due = active.filter((h) => h.dueToday || h.todayStatus);
  const building = active.filter((h) => h.kind === "BUILD");
  const reducing = active.filter((h) => h.kind === "REDUCE");

  return (
    <div className="space-y-6">
      {capHint && !hintHidden && (
        <div role="note" className="flex items-start gap-3 rounded-3xl bg-info-soft px-4 py-3 text-sm text-fg">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
          <p className="min-w-0 flex-1">{capHint}</p>
          <Button size="icon-sm" variant="ghost" aria-label="Hide this tip" onClick={() => setHintHidden(true)}>
            <X aria-hidden />
          </Button>
        </div>
      )}
      <Card className="p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold">Today</h2>
            <p className="text-sm text-muted">
              {dueToday === 0 ? "Nothing scheduled today." : `${doneToday} of ${dueToday} kept so far. Order follows your habit stacks.`}
            </p>
          </div>
          {dueToday > 0 && <ProgressBar value={(doneToday / dueToday) * 100} className="w-40" label="Habits kept today" />}
        </div>
        {due.length > 0 ? (
          <ul className="mt-4 space-y-3">
            {due.map((h) => (
              <TodayRow key={h.id} h={h} date={date} onOpen={setTarget} burst={burst?.id === h.id ? burst.n : 0} onCelebrate={celebrate} />
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted">A free day for your habits. Rest is part of the routine.</p>
        )}
      </Card>

      {building.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[15px] font-semibold">Building</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {building.map((h) => (
              <HabitCard key={h.id} h={h} />
            ))}
          </div>
        </section>
      )}

      {reducing.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold">Reducing</h2>
            <Button asChild variant="link" size="sm">
              <Link to="/behavior">Behaviour plans</Link>
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {reducing.map((h) => (
              <HabitCard key={h.id} h={h} />
            ))}
          </div>
        </section>
      )}

      {paused.length > 0 && (
        <section>
          <button
            type="button"
            onClick={() => setShowPaused((v) => !v)}
            aria-expanded={showPaused}
            className="flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-muted hover:text-fg"
          >
            {showPaused ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />} Paused ({paused.length})
          </button>
          {showPaused && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {paused.map((h) => (
                <HabitCard key={h.id} h={h} />
              ))}
            </div>
          )}
        </section>
      )}

      <Note>
        Consistency is the share of scheduled days you kept over the last 30 days (the small version counts as half). "Back on track" is how often
        a missed day was followed by doing the habit again. Both come from your logs.
      </Note>
      <LogDialog target={target} onClose={() => setTarget(null)} onLogged={(id, s) => CELEBRATE.includes(s) && celebrate(id)} />
    </div>
  );
}

function RankList({ title, rows, empty }: { title: string; rows: AnalyticsRow[]; empty: string }) {
  return (
    <Card>
      <CardHeader title={title} />
      <div className="p-5 pt-3">
        {rows.length === 0 ? (
          <p className="text-sm text-muted">{empty}</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.id}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <Link to={`/habits/${r.id}`} className="truncate font-medium hover:underline">
                    {r.title}
                  </Link>
                  <span className="tabular text-muted">{r.consistency}%</span>
                </div>
                <ProgressBar value={r.consistency} className="mt-1.5" label={`${r.title} consistency`} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function AnalyticsTab() {
  const [days, setDays] = useState<"30" | "90">("30");
  const q = useQuery({ queryKey: ["habits", "analytics", days], queryFn: () => http.get<HabitAnalytics>("/habits/analytics", { days }) });

  return (
    <div className="space-y-6">
      <Segmented label="Window" value={days} onChange={setDays} options={[{ value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
      {q.isLoading ? (
        <Skeleton className="h-64" />
      ) : q.isError || !q.data ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : q.data.habits.length === 0 ? (
        <Card>
          <EmptyState icon={<Leaf />} title="No data yet" description="Log a few days of a habit and patterns will appear here." />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <RankList title="Going well" rows={q.data.best} empty="Not enough scheduled days yet." />
            <RankList title="Needs a smaller step" rows={q.data.hardest} empty="Not enough scheduled days yet." />
          </div>

          <Card>
            <CardHeader title="Daily check-ins" description="Habits done, small versions and missed days, across all habits." />
            <div className="h-56 p-3 pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={q.data.trend} margin={{ left: -20, right: 8, top: 4 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="date" tickFormatter={(d: string) => shortDate(d)} minTickGap={24} {...chartAxis} />
                  <YAxis allowDecimals={false} {...chartAxis} />
                  <Tooltip {...chartTooltip} labelFormatter={(d) => shortDate(String(d))} />
                  <Area type="monotone" dataKey="done" name="Done" stackId="1" stroke={chart(0)} fill={chart(0)} fillOpacity={0.5} />
                  <Area type="monotone" dataKey="partial" name="Small version" stackId="1" stroke={chart(5)} fill={chart(5)} fillOpacity={0.5} />
                  <Area type="monotone" dataKey="missed" name="Missed / slipped" stackId="1" stroke={chart(1)} fill={chart(1)} fillOpacity={0.35} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <CardHeader title="All habits" />
            <div className="overflow-x-auto p-5 pt-3">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="pb-2 font-medium">Habit</th>
                    <th className="pb-2 text-right font-medium">Consistency</th>
                    <th className="pb-2 text-right font-medium">Back on track</th>
                    <th className="hidden pb-2 text-right font-medium sm:table-cell">Best run</th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.habits.map((r) => (
                    <tr key={r.id} className="border-t border-border">
                      <td className="py-2 pr-2">
                        <Link to={`/habits/${r.id}`} className="hover:underline">
                          {r.title}
                        </Link>
                        {r.kind === "REDUCE" && <Pill className="ml-2 bg-surface-2 text-muted">reduce</Pill>}
                      </td>
                      <td className="py-2 text-right tabular">{r.scheduled ? `${r.consistency}%` : "-"}</td>
                      <td className="py-2 text-right tabular">{r.recoveryRate === null ? "-" : `${r.recoveryRate}%`}</td>
                      <td className="hidden py-2 text-right tabular sm:table-cell">{r.bestRun}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader title="What got in the way" description="Notes you added on missed or slipped days - look for repeating triggers." />
            <div className="p-5 pt-3">
              {q.data.missNotes.length === 0 ? (
                <p className="text-sm text-muted">No notes yet. Adding a few words when a day doesn't happen makes patterns visible.</p>
              ) : (
                <ul className="space-y-2">
                  {q.data.missNotes.map((n, i) => (
                    <li key={i} className="rounded-2xl bg-surface-2 px-3 py-2 text-sm">
                      <span className="text-xs text-muted">
                        {shortDate(n.date)} - {n.title}
                      </span>
                      <p>{n.note}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
          <Note>{q.data.note}</Note>
        </>
      )}
    </div>
  );
}

export default function Habits() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Habits"
        title="Small actions, repeated"
        description="Showing up matters more than perfect days. Missed a day? Just get back on track next time."
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/behavior">
                <RotateCcw aria-hidden /> Behaviour plans
              </Link>
            </Button>
            <Button asChild variant="accent">
              <Link to="/habits/new">
                <Plus aria-hidden /> New habit
              </Link>
            </Button>
          </>
        }
      />
      <Tabs defaultValue="habits" className="space-y-6">
        <TabsList>
          <TabsTrigger value="habits">Habits</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>
        <TabsContent value="habits">
          <HabitsTab />
        </TabsContent>
        <TabsContent value="analytics">
          <AnalyticsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
