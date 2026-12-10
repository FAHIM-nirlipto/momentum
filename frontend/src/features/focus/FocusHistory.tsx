import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronRight, Play, Timer } from "lucide-react";
import { errorMessage, http } from "@/lib/api";
import { clock, dateLabel, duration, minutes, shortDate } from "@/lib/format";
import type { FocusSession, FocusStats } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, Pill, Segmented, Skeleton } from "@/components/ui/misc";
import { Note, StatTile, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";

type Range = "7" | "30" | "90";

const OUTCOME_TEXT: Record<string, string> = { YES: "Reached", PARTLY: "Partly", NO: "Not this time" };

function hourLabel(h: number) {
  return `${String(h).padStart(2, "0")}:00`;
}

function DepthCard({ stats: s }: { stats: FocusStats }) {
  const deep = s.deepMinutes ?? 0;
  const shallow = s.shallowMinutes ?? 0;
  const total = deep + shallow;
  const deepPct = total > 0 ? Math.round((deep / total) * 100) : 0;
  const fmtQ = (q: number | null) => (q == null ? "–" : `${Number(q).toFixed(1)}`);
  return (
    <Card className="pb-5">
      <CardHeader title="Deep vs shallow" description="How you labelled each session when you started it" />
      <div className="space-y-4 px-5 pt-4">
        {total === 0 ? (
          <p className="text-sm text-muted">No finished session time in this period yet.</p>
        ) : (
          <>
            <div
              className="flex h-3 overflow-hidden rounded-full bg-surface-2"
              role="img"
              aria-label={`Deep ${minutes(deep)}, shallow ${minutes(shallow)}`}
            >
              {deep > 0 && <div className="h-full" style={{ width: `${deepPct}%`, background: chart(0) }} />}
              {shallow > 0 && <div className="h-full" style={{ width: `${100 - deepPct}%`, background: chart(2) }} />}
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <span className="inline-flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ background: chart(0) }} aria-hidden />
                Deep <span className="font-medium tabular">{minutes(deep)}</span>
                <span className="text-muted">({deepPct}%)</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ background: chart(2) }} aria-hidden />
                Shallow <span className="font-medium tabular">{minutes(shallow)}</span>
                <span className="text-muted">({100 - deepPct}%)</span>
              </span>
            </div>
          </>
        )}
        {s.ritualSessions >= 3 ? (
          <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm">
            Quality with the start ritual <span className="font-semibold tabular">{fmtQ(s.qualityWithRitual)}</span> vs without{" "}
            <span className="font-semibold tabular">{fmtQ(s.qualityWithoutRitual)}</span>{" "}
            <span className="text-muted">(your own ratings out of 5, {s.ritualSessions} sessions with the ritual)</span>
          </p>
        ) : (
          <p className="text-[13px] text-muted">
            Tick the "Before you start" checklist in a few sessions ({s.ritualSessions}/3 so far) to compare your own quality ratings with and without it.
          </p>
        )}
      </div>
    </Card>
  );
}

export default function FocusHistory() {
  const [range, setRange] = useState<Range>("30");
  const [allSessions, setAllSessions] = useState(false);
  const stats = useQuery({ queryKey: ["focus", "stats", range], queryFn: () => http.get<FocusStats>("/focus/stats", { days: range }) });
  const from = stats.data?.from;
  const to = stats.data?.to;
  const sessions = useQuery({
    queryKey: ["focus", "sessions", from, to],
    queryFn: () => http.get<FocusSession[]>("/focus/sessions", { from, to }),
    enabled: !!from && !!to,
  });

  const s = stats.data;
  const byHour = useMemo(() => {
    if (!s || s.byHour.length === 0) return [];
    const hours = s.byHour.map((h) => h.hour);
    const lo = Math.min(...hours);
    const hi = Math.max(...hours);
    return Array.from({ length: hi - lo + 1 }, (_, i) => {
      const h = lo + i;
      const row = s.byHour.find((x) => x.hour === h);
      return { hour: h, label: hourLabel(h), minutes: row?.minutes ?? 0, sessions: row?.sessions ?? 0 };
    });
  }, [s]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Deep focus"
        title="Focus history"
        description="Time spent in focus sessions, when it tends to happen and what interrupts it."
        actions={
          <Button asChild variant="accent">
            <Link to="/focus">
              <Play /> Start focus
            </Link>
          </Button>
        }
      />

      <Segmented<Range>
        label="Period"
        value={range}
        onChange={setRange}
        options={[
          { value: "7", label: "7 days" },
          { value: "30", label: "30 days" },
          { value: "90", label: "90 days" },
        ]}
      />

      {stats.isPending ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-64" />
        </div>
      ) : stats.isError ? (
        <ErrorState message={errorMessage(stats.error, "We couldn't load your focus stats.")} onRetry={() => void stats.refetch()} />
      ) : s && s.completed + s.abandoned === 0 ? (
        <Card>
          <EmptyState
            icon={<Timer />}
            title="No focus sessions in this period"
            description="Start with one short session - 15 or 25 minutes is plenty. Patterns appear after a few."
            action={
              <Button asChild variant="accent">
                <Link to="/focus?minutes=25">Start a 25-minute session</Link>
              </Button>
            }
          />
        </Card>
      ) : s ? (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            <StatTile label="Time in sessions" value={minutes(s.totalMinutes)} hint={`${shortDate(s.from)} – ${shortDate(s.to)}`} />
            <StatTile label="Completed" value={s.completed} hint={s.abandoned ? `${s.abandoned} ended early` : "none ended early"} />
            <StatTile label="Completion rate" value={s.completionRate == null ? "–" : `${s.completionRate}%`} hint="completed ÷ all sessions" />
            <StatTile label="Average session" value={minutes(s.avgMinutes)} hint={`longest ${minutes(s.longestMinutes)}`} />
            <StatTile label="Interruptions / hour" value={s.interruptionsPerHour} hint={`${s.interruptions} noted in sessions`} />
            <StatTile label="Consistency" value={`${s.consistency}%`} hint={`${s.daysWithFocus} of ${s.days} days had focus`} />
          </div>
          {s.avgQuality != null && (
            <Note>
              Your average self-rated focus quality: {Number(s.avgQuality).toFixed(1)} / 5 · outcomes: {s.outcomeYes} reached, {s.outcomePartly} partly,{" "}
              {s.outcomeNo} not this time.
            </Note>
          )}

          <DepthCard stats={s} />

          <Card className="pb-4">
            <CardHeader title="Minutes per day" description="Time inside focus sessions" />
            <div className="mt-4 h-56 px-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={s.daily} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tickFormatter={(d: string) => shortDate(d)} {...chartAxis} minTickGap={16} />
                  <YAxis {...chartAxis} allowDecimals={false} />
                  <Tooltip {...chartTooltip} labelFormatter={(d) => dateLabel(String(d))} formatter={(v) => [minutes(Number(v)), "In sessions"]} />
                  <Bar dataKey="minutes" fill={chart(0)} radius={[6, 6, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="pb-4">
              <CardHeader
                title="By hour of day"
                description={s.bestHour != null ? `Most of your session time starts around ${hourLabel(s.bestHour)}` : "Start hour of each session"}
              />
              <div className="mt-4 h-52 px-2">
                {byHour.length === 0 ? (
                  <p className="px-3 text-sm text-muted">Not enough data yet.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={byHour} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                      <XAxis dataKey="label" {...chartAxis} minTickGap={8} />
                      <YAxis {...chartAxis} allowDecimals={false} />
                      <Tooltip {...chartTooltip} formatter={(v) => [minutes(Number(v)), "In sessions"]} />
                      <Bar dataKey="minutes" radius={[6, 6, 0, 0]} maxBarSize={26}>
                        {byHour.map((h) => (
                          <Cell key={h.hour} fill={h.hour === s.bestHour ? chart(1) : chart(0)} fillOpacity={h.hour === s.bestHour ? 1 : 0.55} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>

            <Card className="pb-4">
              <CardHeader title="Top distractions" description="Everything you noted in this period" />
              <div className="mt-4 px-5">
                {s.topDistractions.length === 0 ? (
                  <p className="text-sm text-muted">Nothing noted. When something pulls you away, tap “I got distracted” during a session.</p>
                ) : (
                  <ul className="space-y-3">
                    {s.topDistractions.map((d, i) => {
                      const max = s.topDistractions[0]!.count || 1;
                      return (
                        <li key={d.category} className="text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium">{d.label}</span>
                            <span className="text-muted tabular">
                              {d.count}× · {d.minutesLost} min
                            </span>
                          </div>
                          <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
                            <div className="h-full rounded-full" style={{ width: `${(d.count / max) * 100}%`, background: chart(i + 1) }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </Card>
          </div>

          {s.weekly.length > 0 && (
            <Card className="pb-4">
              <CardHeader title="Weekly trend" description="Minutes in sessions per week (weeks start on Monday)" />
              <div className="mt-4 h-48 px-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={s.weekly} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                    <XAxis dataKey="week" tickFormatter={(d: string) => shortDate(d)} {...chartAxis} />
                    <YAxis {...chartAxis} allowDecimals={false} />
                    <Tooltip {...chartTooltip} labelFormatter={(d) => `Week of ${shortDate(String(d))}`} formatter={(v) => [minutes(Number(v)), "In sessions"]} />
                    <Area type="monotone" dataKey="minutes" stroke={chart(0)} fill={chart(0)} fillOpacity={0.15} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          <Note>{s.note}</Note>
        </>
      ) : null}

      {s && <Card className="pb-2">
        <CardHeader title="Sessions" description={from && to ? `${shortDate(from)} – ${shortDate(to)}` : undefined} />
        {sessions.isPending ? (
          <div className="space-y-2 p-5">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : sessions.isError ? (
          <ErrorState onRetry={() => void sessions.refetch()} />
        ) : (sessions.data ?? []).length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">No finished sessions in this period.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {(sessions.data ?? []).slice(0, allSessions ? undefined : 8).map((x) => (
              <li key={x.id}>
                <Link to={`/focus/sessions/${x.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{x.intention}</p>
                    <p className="truncate text-xs text-muted">
                      {dateLabel(x.localDate)} · {clock(x.startedAt)} · {duration(x.focusedSeconds)} · {x.depth === "SHALLOW" ? "shallow" : "deep"}
                      {x.interruptions ? ` · ${x.interruptions} interruption${x.interruptions === 1 ? "" : "s"}` : ""}
                      {x.taskTitle ? ` · ${x.taskTitle}` : ""}
                    </p>
                  </div>
                  {x.status === "ABANDONED" ? (
                    <Pill className="bg-surface-2 text-muted">Ended early</Pill>
                  ) : x.outcome ? (
                    <Pill className={x.outcome === "YES" ? "bg-success-soft text-success" : "bg-accent-soft text-accent-strong"}>{OUTCOME_TEXT[x.outcome]}</Pill>
                  ) : null}
                  <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {!allSessions && (sessions.data ?? []).length > 8 && (
          <button type="button" onClick={() => setAllSessions(true)} className="w-full cursor-pointer px-5 py-3 text-left text-sm font-semibold text-accent-strong hover:underline">
            Show all {(sessions.data ?? []).length}
          </button>
        )}
      </Card>}
    </div>
  );
}
