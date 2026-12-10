import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, CalendarDays, Info, Sparkles } from "lucide-react";
import { http, ApiError, errorMessage } from "@/lib/api";
import type { DistractionStats, FocusStats, Goal } from "@/lib/types";
import { KIND_LABELS, LEVEL_LABELS, PACE_LABELS, label, minutes, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, Pill, ProgressBar, Segmented, Skeleton } from "@/components/ui/misc";
import { Note, StatTile, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";

// ---------------------------------------------------------------- local types (mirror AnalyticsController)

interface HabitRow {
  id: string;
  title: string;
  kind: string;
  consistency: number;
  recoveryRate: number | null;
  scheduled: number;
  bestRun: number;
}

interface Overview {
  days: number;
  focus: FocusStats;
  habits: {
    days: number;
    habits: HabitRow[];
    best: HabitRow[];
    hardest: HabitRow[];
    trend: { date: string; done: number; partial: number; missed: number }[];
    note: string;
  };
  distractions: DistractionStats;
  learning: {
    byActivity: { activity: string; minutes: number }[];
    daily: { date: string; minutes: number }[];
    byPath: { title: string; minutes: number; weeklyTarget: number }[];
    projectsDone: number;
    modulesMastered: number;
  };
  timeByKind: { kind: string; label: string; color: string; minutes: number }[];
  goals: Goal[];
  tasksDone: { date: string; count: number }[];
  explanation: string;
}

interface MonthNumbers {
  focusMinutes: number;
  focusSessions: number;
  habitDone: number;
  habitMissed: number;
  learningMinutes: number;
  tasksDone: number;
  distractions: number;
  journalDays: number;
}

interface Monthly {
  month: string;
  current: MonthNumbers;
  previous: MonthNumbers;
  goalsCompleted: { title: string; level: string; completedAt: string }[];
  modulesMastered: { title: string; path: string; at: string }[];
}

type Range = "7" | "30" | "90";

const tick = (iso: string) => shortDate(iso);

function hourLabel(h: number | null) {
  if (h === null || h === undefined) return "—";
  return `${String(h).padStart(2, "0")}:00`;
}

function thisMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function Analytics() {
  const [range, setRange] = useState<Range>("30");
  const q = useQuery({
    queryKey: ["analytics", "overview", range],
    queryFn: () => http.get<Overview>("/analytics/overview", { days: range }),
    retry: (n, e) => !(e instanceof ApiError && e.status === 403) && n < 2,
  });
  const locked = q.error instanceof ApiError && q.error.status === 403;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Insights"
        title="Analytics"
        description="Patterns in what you recorded - focus, habits, time, distractions and learning. No combined score, on purpose."
        actions={
          <Segmented
            label="Time range"
            value={range}
            onChange={setRange}
            options={[
              { value: "7", label: "7 days" },
              { value: "30", label: "30 days" },
              { value: "90", label: "90 days" },
            ]}
          />
        }
      />

      {q.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-72 rounded-3xl" />
          <Skeleton className="h-72 rounded-3xl" />
          <Skeleton className="h-72 rounded-3xl" />
          <Skeleton className="h-72 rounded-3xl" />
        </div>
      ) : locked ? (
        <Card className="p-6">
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-spark-soft text-spark">
              <Sparkles className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{errorMessage(q.error)}</p>
              <p className="mt-1 text-sm text-muted">
                Your 7 and 30 day analytics stay free forever. Longer ranges come with Premium - you can see the plans in Settings.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="accent" size="sm" onClick={() => setRange("30")}>
                  Show 30 days
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link to="/settings">See plans</Link>
                </Button>
              </div>
            </div>
          </div>
        </Card>
      ) : q.isError || !q.data ? (
        <Card>
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        </Card>
      ) : (
        <OverviewView o={q.data} />
      )}

      <MonthlyCard />
    </div>
  );
}

function OverviewView({ o }: { o: Overview }) {
  const f = o.focus;
  const empty =
    f.totalMinutes === 0 && o.habits.habits.length === 0 && o.timeByKind.length === 0 && o.distractions.total === 0 && o.learning.byActivity.length === 0;
  if (empty) {
    return (
      <Card>
        <EmptyState
          icon={<BarChart3 />}
          title="Not enough records yet"
          description="Start a focus session, log a habit or track some time - patterns will show up here after a few days."
          action={
            <Button asChild variant="accent">
              <Link to="/today">Go to today</Link>
            </Button>
          }
        />
      </Card>
    );
  }
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2 rounded-2xl bg-surface-2 p-4 text-sm text-muted">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p>{o.explanation}</p>
      </div>

      {/* Focus */}
      <Card>
        <CardHeader title="Focus" description={`${shortDate(f.from)} - ${shortDate(f.to)}`} />
        <div className="space-y-5 p-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Time in focus sessions" value={minutes(f.totalMinutes)} hint={`${f.completed} completed · avg ${minutes(f.avgMinutes)}`} />
            <StatTile label="Completion rate" value={f.completionRate === null ? "—" : `${f.completionRate}%`} hint={`${f.abandoned} ended early`} />
            <StatTile label="Interruptions per hour" value={f.interruptionsPerHour} hint={`${f.interruptions} recorded`} />
            <StatTile label="Best hour" value={hourLabel(f.bestHour)} hint={`${f.daysWithFocus} of ${f.days} days with focus`} />
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={f.daily} margin={{ left: -16, right: 8 }}>
                <XAxis dataKey="date" {...chartAxis} tickFormatter={tick} minTickGap={16} />
                <YAxis {...chartAxis} allowDecimals={false} />
                <Tooltip {...chartTooltip} labelFormatter={(l: string) => shortDate(l)} formatter={(v: number) => [minutes(v), "In focus sessions"]} />
                <Bar dataKey="minutes" fill={chart(0)} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <Note>{f.note}</Note>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Habits */}
        <Card>
          <CardHeader title="Habits" description="Kept, small version and missed per day" />
          <div className="space-y-5 p-5">
            {o.habits.habits.length === 0 ? (
              <p className="text-sm text-muted">
                No habits yet. <Link className="text-accent-strong hover:underline" to="/habits/new">Create one</Link>
              </p>
            ) : (
              <>
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={o.habits.trend} margin={{ left: -20, right: 8 }}>
                      <XAxis dataKey="date" {...chartAxis} tickFormatter={tick} minTickGap={16} />
                      <YAxis {...chartAxis} allowDecimals={false} />
                      <Tooltip {...chartTooltip} labelFormatter={(l: string) => shortDate(l)} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="done" name="Kept" stackId="h" fill={chart(0)} />
                      <Bar dataKey="partial" name="Small version" stackId="h" fill={chart(5)} />
                      <Bar dataKey="missed" name="Missed" stackId="h" fill="var(--border)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <HabitList title="Most consistent" rows={o.habits.best} />
                  <HabitList title="Needs the most support" rows={o.habits.hardest} />
                </div>
              </>
            )}
            <Note>{o.habits.note}</Note>
          </div>
        </Card>

        {/* Time by kind */}
        <Card>
          <CardHeader title="Where time went" description="Tracked time by kind" />
          <div className="p-5">
            {o.timeByKind.length === 0 ? (
              <p className="text-sm text-muted">
                No time tracked in this period. <Link className="text-accent-strong hover:underline" to="/time">Track time</Link>
              </p>
            ) : (
              <div className="grid items-center gap-4 sm:grid-cols-2">
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={o.timeByKind.map((t) => ({ name: KIND_LABELS[t.kind] ?? t.label, value: t.minutes }))}
                        dataKey="value"
                        nameKey="name"
                        innerRadius="55%"
                        outerRadius="85%"
                        paddingAngle={2}
                        stroke="var(--surface)"
                      >
                        {o.timeByKind.map((_, i) => (
                          <Cell key={i} fill={chart(i)} />
                        ))}
                      </Pie>
                      <Tooltip {...chartTooltip} formatter={(v: number) => minutes(v)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="space-y-2 text-sm">
                  {o.timeByKind.map((t, i) => (
                    <li key={t.kind + t.label} className="flex items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: chart(i) }} />
                      <span className="flex-1 truncate">{KIND_LABELS[t.kind] ?? t.label}</span>
                      <span className="tabular text-muted">{minutes(t.minutes)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Note className="mt-4">Rest, family time and entertainment are part of a good life - this only shows where time went, not whether it was "right".</Note>
          </div>
        </Card>

        {/* Distractions */}
        <Card>
          <CardHeader title="Distractions" description={`${o.distractions.total} noted · ${o.distractions.internal} from inside, ${o.distractions.external} from outside`} />
          <div className="p-5">
            {o.distractions.byCategory.length === 0 ? (
              <p className="text-sm text-muted">No distractions noted in this period.</p>
            ) : (
              <div style={{ height: Math.max(140, o.distractions.byCategory.length * 34) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={o.distractions.byCategory} layout="vertical" margin={{ left: 8, right: 16 }}>
                    <XAxis type="number" {...chartAxis} hide allowDecimals={false} />
                    <YAxis type="category" dataKey="label" {...chartAxis} width={130} />
                    <Tooltip {...chartTooltip} formatter={(v: number) => [v, "Times noted"]} />
                    <Bar dataKey="count" fill={chart(1)} radius={[0, 8, 8, 0]} barSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <Note className="mt-3">Noticing a distraction is a skill. More notes can simply mean you're paying closer attention.</Note>
          </div>
        </Card>

        {/* Learning */}
        <Card>
          <CardHeader title="Learning" description={`${o.learning.modulesMastered} modules mastered · ${o.learning.projectsDone} projects done`} />
          <div className="space-y-5 p-5">
            {o.learning.byActivity.length === 0 && o.learning.byPath.length === 0 ? (
              <p className="text-sm text-muted">
                No learning sessions in this period. <Link className="text-accent-strong hover:underline" to="/academy">Open the academy</Link>
              </p>
            ) : (
              <>
                {o.learning.byActivity.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-sm font-semibold">Activity mix</h3>
                    <div className="flex h-3 overflow-hidden rounded-full bg-surface-2">
                      {o.learning.byActivity.map((a, i) => (
                        <div key={a.activity} style={{ flexGrow: a.minutes, background: chart(i) }} title={`${label(a.activity)}: ${minutes(a.minutes)}`} />
                      ))}
                    </div>
                    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                      {o.learning.byActivity.map((a, i) => (
                        <li key={a.activity} className="flex items-center gap-1.5">
                          <span className="size-2 rounded-full" style={{ background: chart(i) }} />
                          {label(a.activity)} {minutes(a.minutes)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {o.learning.byPath.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-sm font-semibold">Minutes by learning path</h3>
                    <ul className="space-y-3">
                      {o.learning.byPath.map((p) => (
                        <li key={p.title}>
                          <div className="flex justify-between gap-2 text-sm">
                            <span className="truncate">{p.title}</span>
                            <span className="tabular text-muted">
                              {minutes(p.minutes)} · weekly target {minutes(p.weeklyTarget)}
                            </span>
                          </div>
                          {o.days === 7 && p.weeklyTarget > 0 && (
                            <ProgressBar value={(p.minutes / p.weeklyTarget) * 100} className="mt-1.5" label={`${p.title} vs weekly target`} />
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
            <Note>Active practice (recall, exercises, projects) tends to stick better than passive watching or reading.</Note>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Tasks */}
        <Card>
          <CardHeader title="Tasks completed" description={`${o.tasksDone.reduce((a, t) => a + Number(t.count), 0)} in this period`} />
          <div className="h-52 p-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={o.tasksDone.map((t) => ({ ...t, count: Number(t.count) }))} margin={{ left: -20, right: 8 }}>
                <XAxis dataKey="date" {...chartAxis} tickFormatter={tick} minTickGap={16} />
                <YAxis {...chartAxis} allowDecimals={false} />
                <Tooltip {...chartTooltip} labelFormatter={(l: string) => shortDate(l)} formatter={(v: number) => [v, "Tasks done"]} />
                <Bar dataKey="count" fill={chart(2)} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Goals */}
        <Card>
          <CardHeader title="Goals" description="Progress of active goals" />
          <div className="p-5">
            {o.goals.length === 0 ? (
              <p className="text-sm text-muted">
                No active goals. <Link className="text-accent-strong hover:underline" to="/goals">Set a goal</Link>
              </p>
            ) : (
              <ul className="space-y-3">
                {o.goals.map((g) => {
                  const pace = PACE_LABELS[g.pace] ?? PACE_LABELS.NO_DEADLINE;
                  return (
                    <li key={g.id}>
                      <Link to={`/goals/${g.id}`} className="block rounded-xl hover:bg-surface-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate text-sm font-medium">{g.title}</span>
                          <Pill className={cn("shrink-0", pace.tone)}>{pace.text}</Pill>
                        </div>
                        <div className="mt-1 flex items-center gap-3">
                          <ProgressBar value={g.progress} label={`${g.title} progress`} />
                          <span className="w-10 text-right text-xs tabular text-muted">{g.progress}%</span>
                        </div>
                        <span className="text-xs text-muted">{LEVEL_LABELS[g.level] ?? g.level}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function HabitList({ title, rows }: { title: string; rows: HabitRow[] }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">—</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {rows.map((h) => (
            <li key={h.id}>
              <Link to={`/habits/${h.id}`} className="flex justify-between gap-2 rounded-lg hover:underline">
                <span className="truncate">{h.title}</span>
                <span className="tabular text-muted">{h.consistency}%</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- monthly report

const MONTH_ROWS: { key: keyof MonthNumbers; label: string; fmt: (n: number) => string }[] = [
  { key: "focusMinutes", label: "Time in focus sessions", fmt: (n) => minutes(n) },
  { key: "focusSessions", label: "Completed focus sessions", fmt: String },
  { key: "habitDone", label: "Habit days kept", fmt: String },
  { key: "habitMissed", label: "Habit days missed", fmt: String },
  { key: "learningMinutes", label: "Learning", fmt: (n) => minutes(n) },
  { key: "tasksDone", label: "Tasks done", fmt: String },
  { key: "distractions", label: "Distractions noted", fmt: String },
  { key: "journalDays", label: "Days with a journal entry", fmt: String },
];

function MonthlyCard() {
  const [month, setMonth] = useState(thisMonth());
  const q = useQuery({
    queryKey: ["analytics", "monthly", month],
    queryFn: () => http.get<Monthly>("/analytics/monthly", { month }),
    retry: (n, e) => !(e instanceof ApiError && e.status === 403) && n < 2,
    enabled: /^\d{4}-\d{2}$/.test(month),
  });
  const locked = q.error instanceof ApiError && q.error.status === 403;

  return (
    <Card>
      <CardHeader
        title={<span className="flex items-center gap-2"><CalendarDays className="size-4" /> Monthly growth report</span>}
        description="This month compared with the month before."
        action={
          !locked ? (
            <label className="shrink-0">
              <span className="sr-only">Month</span>
              <Input type="month" value={month} max={thisMonth()} onChange={(e) => setMonth(e.target.value)} className="h-9 w-40 text-sm" />
            </label>
          ) : null
        }
      />
      <div className="p-5">
        {q.isLoading ? (
          <Skeleton className="h-48" />
        ) : locked ? (
          <div className="rounded-2xl bg-spark-soft/60 p-4 text-sm">
            <p className="font-medium">{errorMessage(q.error)}</p>
            <p className="mt-1 text-muted">Everything above stays available on the free plan. </p>
            <Button asChild variant="link" size="sm" className="mt-1 px-0">
              <Link to="/settings">See plans in Settings</Link>
            </Button>
          </div>
        ) : q.isError || !q.data ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        ) : (
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-border">
              <table className="w-full text-sm">
                <thead className="bg-surface-2 text-xs text-muted">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Measure</th>
                    <th className="px-3 py-2 text-right font-medium">Previous</th>
                    <th className="px-3 py-2 text-right font-medium">{q.data.month}</th>
                  </tr>
                </thead>
                <tbody>
                  {MONTH_ROWS.map((r) => (
                    <tr key={r.key} className="border-t border-border">
                      <td className="px-3 py-2">{r.label}</td>
                      <td className="px-3 py-2 text-right tabular text-muted">{r.fmt(Number(q.data.previous[r.key]))}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular">{r.fmt(Number(q.data.current[r.key]))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <h3 className="mb-2 text-sm font-semibold">Goals completed</h3>
                {q.data.goalsCompleted.length === 0 ? (
                  <p className="text-sm text-muted">None this month.</p>
                ) : (
                  <ul className="space-y-1 text-sm">
                    {q.data.goalsCompleted.map((g, i) => (
                      <li key={i}>
                        {g.title} <span className="text-xs text-muted">· {LEVEL_LABELS[g.level] ?? g.level}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold">Modules mastered</h3>
                {q.data.modulesMastered.length === 0 ? (
                  <p className="text-sm text-muted">None this month.</p>
                ) : (
                  <ul className="space-y-1 text-sm">
                    {q.data.modulesMastered.map((m, i) => (
                      <li key={i}>
                        {m.title} <span className="text-xs text-muted">· {m.path}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <Note>Totals for each calendar month from your own records. Months have different lengths, so compare gently.</Note>
          </div>
        )}
      </div>
    </Card>
  );
}
