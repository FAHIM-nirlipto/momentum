import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowRight,
  BookOpen,
  CalendarPlus,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  CornerDownRight,
  Repeat,
  Lightbulb,
  Moon,
  Play,
  Sparkles,
  SkipForward,
  Target,
  Timer,
} from "lucide-react";
import { toast } from "sonner";
import { http } from "@/lib/api";
import type { Dashboard as DashboardData, TimeBlock } from "@/lib/types";
import { useAction, useNow } from "@/lib/hooks";
import { KIND_LABELS, LEVEL_LABELS, PACE_LABELS, dateLabel, label, minuteToTime, minutes } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, Pill, ProgressBar, Skeleton } from "@/components/ui/misc";
import { Note, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";
import { cn } from "@/lib/utils";

const INVALIDATE_ALL = [["dashboard"], ["plan"], ["tasks"], ["habits"], ["coach"]];

function greeting(hour: number) {
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default function Dashboard() {
  const q = useQuery({ queryKey: ["dashboard"], queryFn: () => http.get<DashboardData>("/dashboard") });
  const now = useNow(60_000);
  const hour = new Date(now).getHours();

  if (q.isPending) return <DashboardSkeleton />;
  if (q.isError || !q.data) {
    return (
      <div>
        <PageHeader title="Today" />
        <Card>
          <ErrorState message="We couldn't load your day right now." onRetry={() => q.refetch()} />
        </Card>
      </div>
    );
  }

  const d = q.data;
  const advanced = d.mode === "ADVANCED";
  const firstName = d.name?.split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={dateLabel(d.date)}
        title={`${greeting(hour)}${firstName ? `, ${firstName}` : ""}`}
        description={d.vision ? <>Your vision: <span className="text-fg">{d.vision}</span></> : "One clear outcome, a little focus, and the habits that matter."}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/planner">
              <CalendarPlus /> Planner
            </Link>
          </Button>
        }
      />

      {!d.eveningReviewDone && hour >= 18 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 bg-info-soft p-5">
          <div className="flex items-start gap-3">
            <Moon className="mt-0.5 size-5 text-info" aria-hidden />
            <div>
              <p className="font-semibold">Ready to close the day?</p>
              <p className="text-sm text-muted">A two-minute evening review helps tomorrow start easier.</p>
            </div>
          </div>
          <Button variant="accent" size="sm" asChild>
            <Link to="/review/daily">Start evening review</Link>
          </Button>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <PlanCard d={d} />
          {advanced && <NowCard d={d} />}
          <HabitsCard d={d} />
          {advanced && d.learning.length > 0 && <LearningCard d={d} />}
        </div>
        <div className="space-y-4">
          <FocusCard d={d} />
          {d.reviewsDue > 0 && (
            <Link
              to="/academy"
              className="flex items-center gap-3 rounded-3xl border border-border bg-surface p-4 transition-colors hover:bg-surface-2"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-info-soft text-info">
                <Repeat className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">Spaced review due</span>
                <span className="block text-xs text-muted">
                  {d.reviewsDue} {d.reviewsDue === 1 ? "item is" : "items are"} ready - a quick recall now helps it stick.
                </span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden />
            </Link>
          )}
          <RecommendationCard d={d} />
          {advanced && d.growth && <GrowthCard growth={d.growth} />}
        </div>
      </div>

      {advanced && (
        <div className="grid gap-4 md:grid-cols-2">
          <WeekFocusCard d={d} />
          <TimeTodayCard d={d} />
        </div>
      )}

      {advanced && <GoalsCard d={d} />}

      {!advanced && (
        <Note className="text-center">
          You're on the simple dashboard. Switch to Advanced in{" "}
          <Link to="/settings" className="font-medium text-accent-strong hover:underline">
            settings
          </Link>{" "}
          to also see time, goals, learning and weekly focus here.
        </Note>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- plan

function PlanCard({ d }: { d: DashboardData }) {
  const done = useAction((id: string) => http.post(`/tasks/${id}/status`, { status: "DONE" }), {
    invalidate: INVALIDATE_ALL,
    success: "Nice - priority done",
  });

  if (!d.plan) {
    return (
      <Card>
        <EmptyState
          icon={<Target />}
          title="No plan for today yet"
          description="Pick one main outcome and up to three priorities. It takes about two minutes."
          action={
            <Button variant="accent" asChild>
              <Link to="/planner">Plan your day</Link>
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <Card className="pb-5">
      <CardHeader
        title="Today's plan"
        description={d.plan.committedAt ? "Committed" : "Draft - review and commit it in the planner"}
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link to="/planner">Open</Link>
          </Button>
        }
      />
      <div className="space-y-4 px-5 pt-4">
        <div className="rounded-2xl bg-accent-soft p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-accent-strong">Today's highlight</p>
          <p className="mt-1 font-display text-xl leading-snug">{d.plan.mainOutcome || "Not set yet"}</p>
        </div>
        {d.priorities.length === 0 ? (
          <p className="text-sm text-muted">
            No priority tasks chosen.{" "}
            <Link to="/planner" className="font-medium text-accent-strong hover:underline">
              Choose up to three
            </Link>
          </p>
        ) : (
          <ul className="space-y-2">
            {d.priorities.map((t, i) => {
              const isDone = t.status === "DONE";
              return (
                <li key={t.id} className="flex items-center gap-3 rounded-2xl border border-border p-3">
                  <button
                    type="button"
                    disabled={isDone || done.isPending}
                    onClick={() => done.mutate(t.id)}
                    aria-label={isDone ? `${t.title} is done` : `Mark ${t.title} done`}
                    className="cursor-pointer rounded-full text-muted hover:text-success disabled:cursor-default"
                  >
                    {isDone ? <CheckCircle2 className="size-6 text-success" /> : <Circle className="size-6" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={cn("truncate font-medium", isDone && "text-muted line-through")}>
                      <span className="mr-1.5 text-xs text-muted">{i + 1}.</span>
                      {t.title}
                    </p>
                    {(t.goalTitle || t.estimateMinutes) && (
                      <p className="truncate text-xs text-muted">
                        {t.goalTitle}
                        {t.goalTitle && t.estimateMinutes ? " · " : ""}
                        {t.estimateMinutes ? `~${minutes(t.estimateMinutes)}` : ""}
                      </p>
                    )}
                  </div>
                  {!isDone && (
                    <Button variant="ghost" size="icon-sm" asChild>
                      <Link to={`/focus?task=${t.id}`} aria-label={`Focus on ${t.title}`}>
                        <Play />
                      </Link>
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- focus

function FocusCard({ d }: { d: DashboardData }) {
  const planned = d.plan?.plannedFocusMinutes ?? 0;
  const pct = planned > 0 ? (d.focusDoneMinutes / planned) * 100 : 0;
  return (
    <Card className="p-5">
      {d.liveFocus ? (
        <div className="space-y-3">
          <Pill className="bg-success-soft text-success">
            <span className="size-1.5 animate-pulse rounded-full bg-success" /> {d.liveFocus.status === "PAUSED" ? "Paused" : "In progress"}
          </Pill>
          <p className="font-display text-xl leading-snug">{d.liveFocus.intention || d.liveFocus.taskTitle || "Focus session"}</p>
          <Button variant="accent" size="lg" className="w-full" asChild>
            <Link to="/focus">
              <Timer /> Return to focus
            </Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {d.resumeHint ? (
            <Link
              to={d.resumeHint.taskId ? `/focus?task=${d.resumeHint.taskId}` : "/focus"}
              className="block rounded-2xl bg-accent-soft p-3 text-sm transition-colors hover:bg-surface-2"
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent-strong">
                <CornerDownRight className="size-3.5" aria-hidden /> Pick up where you left off
              </span>
              <span className="mt-1 block break-words">{d.resumeHint.parkNote}</span>
              {d.resumeHint.taskTitle && <span className="mt-0.5 block truncate text-xs text-muted">{d.resumeHint.taskTitle}</span>}
            </Link>
          ) : (
            <p className="text-sm text-muted">Ready when you are.</p>
          )}
          <Button variant="accent" size="lg" className="h-14 w-full text-base" asChild>
            <Link to={d.priorities.find((t) => t.status !== "DONE") ? `/focus?task=${d.priorities.find((t) => t.status !== "DONE")!.id}` : "/focus"}>
              <Play /> Start focus
            </Link>
          </Button>
        </div>
      )}
      <div className="mt-4 space-y-1.5">
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-muted">Time in focus sessions today</span>
          <span className="font-semibold tabular">
            {minutes(d.focusDoneMinutes)}
            {planned > 0 && <span className="font-normal text-muted"> / {minutes(planned)}</span>}
          </span>
        </div>
        {planned > 0 && <ProgressBar value={pct} label="Focus time against plan" />}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- now / next block

function NowCard({ d }: { d: DashboardData }) {
  const navigate = useNavigate();
  const act = useAction(
    (v: { block: TimeBlock; status: "STARTED" | "SKIPPED" }) => http.post(`/plans/blocks/${v.block.id}/status`, { status: v.status }),
    {
      invalidate: INVALIDATE_ALL,
      onSuccess: (_, v) => {
        if (v.status === "STARTED") navigate(v.block.taskId ? `/focus?task=${v.block.taskId}` : "/focus");
      },
    },
  );
  const { current, next, needsReview } = d.now;
  const block = current ?? next;

  return (
    <Card className="pb-5">
      <CardHeader title={current ? "Right now" : "Up next"} description={current ? undefined : next ? undefined : "No more blocks planned for today"} />
      <div className="space-y-3 px-5 pt-4">
        {block ? (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border p-4">
            <Clock className="size-5 text-accent-strong" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted tabular">
                {minuteToTime(block.startMinute)} – {minuteToTime(block.endMinute)} · {label(block.kind)}
              </p>
              <p className="truncate font-medium">{block.label}</p>
              {block.taskTitle && <p className="truncate text-xs text-muted">{block.taskTitle}</p>}
            </div>
            {block.status === "PLANNED" ? (
              <div className="flex gap-2">
                <Button size="sm" variant="accent" loading={act.isPending && act.variables?.status === "STARTED"} onClick={() => act.mutate({ block, status: "STARTED" })}>
                  <Play /> Start
                </Button>
                <Button size="sm" variant="outline" loading={act.isPending && act.variables?.status === "SKIPPED"} onClick={() => act.mutate({ block, status: "SKIPPED" })}>
                  <SkipForward /> Skip
                </Button>
              </div>
            ) : (
              <Pill className="bg-surface-2 text-muted">{label(block.status)}</Pill>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted">
            Your timeline is clear.{" "}
            <Link to="/planner" className="font-medium text-accent-strong hover:underline">
              Add a time block
            </Link>{" "}
            if it helps.
          </p>
        )}
        {needsReview.length > 0 && (
          <Link to="/planner" className="flex items-center justify-between rounded-2xl bg-warning-soft px-4 py-3 text-sm">
            <span>
              {needsReview.length === 1 ? "1 earlier block is" : `${needsReview.length} earlier blocks are`} waiting for a quick check-in
            </span>
            <ArrowRight className="size-4" />
          </Link>
        )}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- habits

function HabitsCard({ d }: { d: DashboardData }) {
  const log = useAction(
    (v: { id: string; status: "DONE" | "PARTIAL" }) => http.post(`/habits/${v.id}/logs`, { date: d.date, status: v.status }),
    { invalidate: [["dashboard"], ["habits"], ["habit"], ["growth"]], success: "Logged - well done" },
  );
  const items = d.habits.items;
  return (
    <Card className="pb-5">
      <CardHeader
        title="Habits for today"
        description={items.length > 0 ? `${d.habits.done} of ${d.habits.due} logged` : undefined}
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link to="/habits">All habits</Link>
          </Button>
        }
      />
      {items.length === 0 ? (
        <EmptyState
          className="py-8"
          icon={<Sparkles />}
          title="Nothing due today"
          description="Habits you schedule for today will show up here."
          action={
            <Button variant="outline" size="sm" asChild>
              <Link to="/habits/new">Create a habit</Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-2 px-5 pt-4">
          {items.map((h) => {
            const logged = !!h.status;
            const pending = log.isPending && log.variables?.id === h.id;
            return (
              <li key={h.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border p-3">
                <div className="min-w-0 flex-1">
                  <Link to={`/habits/${h.id}`} className="block truncate font-medium hover:underline">
                    {h.title}
                  </Link>
                  {h.minimumAction && h.kind === "BUILD" && <p className="truncate text-xs text-muted">Small version: {h.minimumAction}</p>}
                  {h.kind === "REDUCE" && <p className="text-xs text-muted">Habit you're reducing</p>}
                </div>
                {logged ? (
                  <Pill className={h.status === "DONE" ? "bg-success-soft text-success" : "bg-accent-soft text-accent-strong"}>
                    <Check className="size-3" /> {h.status === "PARTIAL" ? "Small version" : label(h.status)}
                  </Pill>
                ) : (
                  <div className="flex gap-2">
                    {h.kind === "BUILD" && h.minimumAction && (
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => log.mutate({ id: h.id, status: "PARTIAL" })}>
                        Small version
                      </Button>
                    )}
                    <Button size="sm" variant="accent" loading={pending && log.variables?.status === "DONE"} disabled={pending} onClick={() => log.mutate({ id: h.id, status: "DONE" })}>
                      <Check /> {h.kind === "REDUCE" ? "Kept to plan" : "Done"}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- learning

function LearningCard({ d }: { d: DashboardData }) {
  return (
    <Card className="pb-5">
      <CardHeader
        title="Learning"
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link to="/academy">Academy</Link>
          </Button>
        }
      />
      <ul className="space-y-2 px-5 pt-4">
        {d.learning.map((p) => (
          <li key={p.id}>
            <Link to={`/academy/paths/${p.id}`} className="flex items-center gap-3 rounded-2xl border border-border p-3 hover:bg-surface-2">
              <BookOpen className="size-5 shrink-0 text-accent-strong" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.title}</p>
                <p className="truncate text-xs text-muted">
                  {p.next ? `Next: ${p.next.title}` : "All steps done"} · {p.itemsDone}/{p.itemsTotal} steps · {minutes(p.minutesThisWeek)} this week
                </p>
              </div>
              <ArrowRight className="size-4 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------- coach recommendation

function RecommendationCard({ d }: { d: DashboardData }) {
  const navigate = useNavigate();
  const rec = d.recommendation;
  const decide = useAction(
    (status: "ACCEPTED" | "DISMISSED") => http.post(`/coach/recommendations/${rec!.id}/decision`, { status }),
    {
      invalidate: [["dashboard"], ["coach"]],
      onSuccess: (_, status) => {
        if (status === "DISMISSED") toast("Dismissed - the coach will suggest something else later.");
        if (status === "ACCEPTED" && rec?.actionLink) navigate(rec.actionLink);
      },
    },
  );

  if (!rec) {
    return (
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <Lightbulb className="mt-0.5 size-5 text-spark" aria-hidden />
          <div>
            <p className="font-semibold">No suggestion right now</p>
            <p className="text-sm text-muted">
              The coach looks at your patterns and suggests one small change at a time.{" "}
              <Link to="/coach" className="font-medium text-accent-strong hover:underline">
                Talk to the coach
              </Link>
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="flex items-center gap-2">
        <Lightbulb className="size-4 text-spark" aria-hidden />
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">One suggestion</p>
      </div>
      <h2 className="mt-2 text-lg font-semibold leading-snug">{rec.title}</h2>
      <p className="mt-1 text-sm">{rec.body}</p>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-xs font-semibold text-muted">What we noticed</dt>
          <dd className="mt-0.5">{rec.observation}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-muted">Why</dt>
          <dd className="mt-0.5">{rec.reason}</dd>
        </div>
      </dl>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button variant="accent" size="sm" loading={decide.isPending && decide.variables === "ACCEPTED"} disabled={decide.isPending} onClick={() => decide.mutate("ACCEPTED")}>
          {rec.actionLink ? "Accept & go" : "Accept"}
        </Button>
        <Button variant="ghost" size="sm" loading={decide.isPending && decide.variables === "DISMISSED"} disabled={decide.isPending} onClick={() => decide.mutate("DISMISSED")}>
          Not now
        </Button>
        {rec.actionLink && (
          <Button variant="link" size="sm" asChild>
            <Link to={rec.actionLink}>Just look</Link>
          </Button>
        )}
      </div>
      <Note className="mt-3">Based on your own records{rec.source === "AI" ? " (AI-assisted)" : " (rule-based)"}.</Note>
    </Card>
  );
}

// ---------------------------------------------------------------- growth

function GrowthCard({ growth }: { growth: NonNullable<DashboardData["growth"]> }) {
  const span = Math.max(1, growth.nextLevelXp - growth.levelStartXp);
  const into = growth.xp - growth.levelStartXp;
  return (
    <Card className="p-5">
      <div className="flex items-baseline justify-between">
        <p className="text-sm text-muted">Growth level</p>
        <Link to="/growth" className="text-sm font-medium text-accent-strong hover:underline">
          Details
        </Link>
      </div>
      <p className="mt-1 font-display text-3xl font-semibold tabular">Level {growth.level}</p>
      <ProgressBar className="mt-3" value={(into / span) * 100} label="XP towards next level" />
      <Note className="mt-2">
        {growth.xp} XP · {Math.max(0, growth.nextLevelXp - growth.xp)} XP to level {growth.level + 1}
      </Note>
    </Card>
  );
}

// ---------------------------------------------------------------- charts

function WeekFocusCard({ d }: { d: DashboardData }) {
  const data = d.weekFocusDaily.map((p) => ({
    date: p.date,
    day: new Date(p.date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short" }),
    minutes: p.minutes ?? 0,
  }));
  return (
    <Card className="pb-4">
      <CardHeader title="Focus this week" description={`${minutes(d.weekFocusMinutes)} in focus sessions`} />
      <div className="h-40 px-3 pt-3">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
            <XAxis dataKey="day" {...chartAxis} />
            <YAxis {...chartAxis} allowDecimals={false} />
            <Tooltip {...chartTooltip} formatter={(v: number) => [minutes(v), "Focus"]} labelFormatter={(_, p) => (p?.[0] ? dateLabel(p[0].payload.date) : "")} />
            <Bar dataKey="minutes" radius={[6, 6, 0, 0]}>
              {data.map((p) => (
                <Cell key={p.date} fill={p.date === d.date ? chart(1) : chart(0)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Note className="px-5 pt-2">Minutes recorded in completed or ended focus sessions, Monday to Sunday.</Note>
    </Card>
  );
}

function TimeTodayCard({ d }: { d: DashboardData }) {
  const order = Object.keys(KIND_LABELS);
  const data = Object.entries(d.timeToday.byKind)
    .filter(([, m]) => m > 0)
    .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
    .map(([kind, m]) => ({ kind, name: KIND_LABELS[kind] ?? label(kind), minutes: m }));

  return (
    <Card className="pb-4">
      <CardHeader
        title="Time today"
        description={`${minutes(d.timeToday.trackedMinutes)} tracked`}
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link to="/time">Track time</Link>
          </Button>
        }
      />
      {data.length === 0 ? (
        <EmptyState className="py-8" icon={<Clock />} title="Nothing tracked yet today" description="Track what you do to see where your time goes. Rest counts too." />
      ) : (
        <div className="px-3 pt-3" style={{ height: data.length * 34 + 16 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="name" width={110} {...chartAxis} />
              <Tooltip {...chartTooltip} formatter={(v: number) => [minutes(v), "Time"]} />
              <Bar dataKey="minutes" radius={[0, 6, 6, 0]} barSize={18}>
                {data.map((p, i) => (
                  <Cell key={p.kind} fill={chart(i)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <Note className="px-5 pt-2">From your time entries. Not tracked so far: {minutes(d.timeToday.untrackedMinutes)}.</Note>
    </Card>
  );
}

// ---------------------------------------------------------------- goals

function GoalsCard({ d }: { d: DashboardData }) {
  return (
    <Card className="pb-5">
      <CardHeader
        title="Goals"
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link to="/goals">All goals</Link>
          </Button>
        }
      />
      {d.goals.length === 0 ? (
        <EmptyState
          className="py-8"
          icon={<Target />}
          title="No active goals"
          description="Start with one goal that matters to you."
          action={
            <Button variant="outline" size="sm" asChild>
              <Link to="/goals">Create a goal</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-3 px-5 pt-4 sm:grid-cols-2">
          {d.goals.map((g) => {
            const pace = PACE_LABELS[g.pace];
            return (
              <li key={g.id}>
                <Link to={`/goals/${g.id}`} className="block rounded-2xl border border-border p-4 hover:bg-surface-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted">{LEVEL_LABELS[g.level]}</span>
                    {pace && <Pill className={pace.tone}>{pace.text}</Pill>}
                  </div>
                  <p className="mt-1 line-clamp-2 font-medium">{g.title}</p>
                  <div className="mt-3 flex items-center gap-3">
                    <ProgressBar value={g.progress} label={`${g.title} progress`} />
                    <span className="text-xs font-semibold tabular">{g.progress}%</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- skeleton

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <div className="space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Skeleton className="h-56 rounded-3xl" />
          <Skeleton className="h-48 rounded-3xl" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-40 rounded-3xl" />
          <Skeleton className="h-64 rounded-3xl" />
        </div>
      </div>
    </div>
  );
}
