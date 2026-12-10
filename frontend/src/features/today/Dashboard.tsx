import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock,
  CornerDownRight,
  Repeat,
  Lightbulb,
  Moon,
  Pencil,
  Play,
  Plus,
  Sparkles,
  SkipForward,
  Sprout,
  Target,
  Timer,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { ApiError, errorMessage, http } from "@/lib/api";
import type { Dashboard as DashboardData, FocusSession, PlanDay, Task, TimeBlock } from "@/lib/types";
import { useAction, useNow } from "@/lib/hooks";
import { KIND_LABELS, LEVEL_LABELS, PACE_LABELS, dateLabel, label, minuteToTime, minutes } from "@/lib/format";
import { useAuth } from "@/stores/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, EmptyState, ErrorState, Pill, ProgressBar, Skeleton } from "@/components/ui/misc";
import { Note, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";
import { cn } from "@/lib/utils";
import { LogDialog, fetchHabits, type LogTarget } from "@/features/habits/habitUi";
import { DAY_PARTS, HabitCheckRow, dayPart } from "@/features/habits/HabitCheckRow";

const INVALIDATE_ALL = [["dashboard"], ["plan"], ["tasks"], ["habits"], ["coach"]];

function greeting(hour: number) {
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/**
 * Today is a guided day, not a dashboard: Plan (one highlight + up to three key tasks, Powerful Focus day 7) ->
 * Do (one obvious next step, one tap to start - Atomic Habits ch. 12) -> Close (two-minute evening review).
 * Charts and secondary numbers wait below, only in Advanced mode.
 */
export default function Dashboard() {
  const q = useQuery({ queryKey: ["dashboard"], queryFn: () => http.get<DashboardData>("/dashboard") });
  const now = useNow(60_000);
  const hour = new Date(now).getHours();
  const [editingPlan, setEditingPlan] = useState(false);

  if (q.isPending) return <DashboardSkeleton />;
  if (q.isError || !q.data) {
    return (
      <Card>
        <ErrorState message="We couldn't load your day right now." onRetry={() => q.refetch()} />
      </Card>
    );
  }

  const d = q.data;
  const advanced = d.mode === "ADVANCED";
  const firstName = d.name?.split(" ")[0];
  const planned = !!d.plan?.committedAt && !!d.plan.mainOutcome;
  const showPlanner = !planned || editingPlan;

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-strong">{dateLabel(d.date)}</p>
          <h1 className="mt-1 font-display text-3xl leading-tight tracking-tight sm:text-[2.1rem]">
            {greeting(hour)}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          {d.vision && (
            <p className="mt-1 text-[15px] text-muted">
              Becoming: <span className="text-fg">{d.vision}</span>
            </p>
          )}
        </div>
        <DayRhythm d={d} planned={planned} onPlan={() => setEditingPlan(true)} />
      </header>

      {showPlanner ? (
        <MorningPlan d={d} onDone={() => setEditingPlan(false)} onCancel={planned ? () => setEditingPlan(false) : undefined} />
      ) : (
        <NextStep d={d} hour={hour} />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          {!showPlanner && <KeyTasks d={d} onEdit={() => setEditingPlan(true)} />}
          <HabitsToday />
          {advanced && <NowCard d={d} />}
          {advanced && d.learning.length > 0 && <LearningCard d={d} />}
        </div>
        <div className="min-w-0 space-y-4">
          <FocusStat d={d} />
          {d.reviewsDue > 0 && (
            <Link
              to="/academy"
              className="flex items-center gap-3 rounded-3xl border border-border bg-surface p-4 transition-colors hover:bg-surface-2"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-info-soft text-info">
                <Repeat className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{d.reviewsDue} quick recall{d.reviewsDue === 1 ? "" : "s"} ready</span>
                <span className="block text-xs text-muted">Two minutes of recall now helps it stick.</span>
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
          Today shows only what you need right now. Charts for time, goals and learning are in{" "}
          <Link to="/analytics" className="font-medium text-accent-strong hover:underline">
            Insights
          </Link>{" "}
          (or switch Today to Advanced in{" "}
          <Link to="/settings/preferences" className="font-medium text-accent-strong hover:underline">
            settings
          </Link>
          ).
        </Note>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- day rhythm (plan -> do -> close)

function DayRhythm({ d, planned, onPlan }: { d: DashboardData; planned: boolean; onPlan: () => void }) {
  const doneTasks = d.priorities.filter((t) => t.status === "DONE").length;
  const steps = [
    { n: 1, title: "Plan", detail: planned ? "Done" : "1 minute", done: planned, onClick: onPlan, to: undefined as string | undefined },
    {
      n: 2,
      title: "Do",
      detail: d.priorities.length ? `${doneTasks}/${d.priorities.length} key tasks` : `${minutes(d.focusDoneMinutes)} focused`,
      done: d.priorities.length > 0 && doneTasks === d.priorities.length,
      to: "/focus",
    },
    { n: 3, title: "Close", detail: d.eveningReviewDone ? "Done" : "2 minutes", done: d.eveningReviewDone, to: "/review/daily" },
  ];
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Your day">
      {steps.map((s) => {
        const inner = (
          <>
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                s.done ? "bg-success text-white" : "bg-surface-2 text-muted",
              )}
            >
              {s.done ? <Check className="size-4" strokeWidth={3} /> : s.n}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight">{s.title}</span>
              <span className="block truncate text-xs text-muted">{s.detail}</span>
            </span>
          </>
        );
        const cls = "flex w-full items-center gap-2.5 rounded-2xl border border-border bg-surface px-3 py-2.5 text-left transition-colors hover:bg-surface-2";
        return (
          <li key={s.n}>
            {s.to ? (
              <Link to={s.to} className={cls}>
                {inner}
              </Link>
            ) : (
              <button type="button" onClick={s.onClick} className={cn(cls, "cursor-pointer")}>
                {inner}
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}

// ---------------------------------------------------------------- morning plan (inline, one minute)

function MorningPlan({ d, onDone, onCancel }: { d: DashboardData; onDone: () => void; onCancel?: () => void }) {
  const qc = useQueryClient();
  const open = useQuery({ queryKey: ["tasks", "OPEN"], queryFn: () => http.get<Task[]>("/tasks", { view: "OPEN" }) });
  const [outcome, setOutcome] = useState(d.plan?.mainOutcome ?? "");
  const [picked, setPicked] = useState<string[]>(() =>
    [d.plan?.priority1TaskId, d.plan?.priority2TaskId, d.plan?.priority3TaskId].filter((x): x is string => !!x),
  );
  const [newTask, setNewTask] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const options = useMemo(() => {
    const map = new Map<string, Task>();
    d.priorities.forEach((t) => map.set(t.id, t));
    (open.data ?? []).forEach((t) => map.set(t.id, t));
    return [...map.values()].filter((t) => t.status !== "DONE" || picked.includes(t.id)).slice(0, 12);
  }, [open.data, d.priorities, picked]);

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 3 ? p : [...p, id]));

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    const title = newTask.trim();
    if (!title) return;
    setAdding(true);
    try {
      const t = await http.post<Task>("/tasks", { title: title.slice(0, 200), priority: 1, scheduledDate: d.date });
      qc.setQueryData<Task[]>(["tasks", "OPEN"], (old) => [t, ...(old ?? [])]);
      void qc.invalidateQueries({ queryKey: ["tasks"] });
      setPicked((p) => (p.length >= 3 ? p : [...p, t.id]));
      setNewTask("");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAdding(false);
    }
  }

  const commit = useAction(
    () =>
      http.put<PlanDay>(`/plans/day/${d.date}?commit=true`, {
        mainOutcome: outcome.trim() || null,
        priority1TaskId: picked[0] ?? null,
        priority2TaskId: picked[1] ?? null,
        priority3TaskId: picked[2] ?? null,
        plannedFocusMinutes: d.plan?.plannedFocusMinutes ?? 120,
        restNote: d.plan?.restNote ?? null,
        intention: d.plan?.intention ?? null,
      }),
    { invalidate: INVALIDATE_ALL, success: "Your day is set. Start with the first step.", onSuccess: onDone },
  );

  const submit = () => {
    if (!outcome.trim()) {
      setError("Write one thing that would make today a win.");
      document.getElementById("plan-outcome")?.focus();
      return;
    }
    setError(null);
    commit.mutate(undefined);
  };

  return (
    <Card className="overflow-hidden border-accent/20">
      <div className="bg-accent-soft/60 px-5 py-4 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-strong">Step 1 · Plan your day</p>
        <p className="mt-0.5 text-sm text-muted">Decide once now, so you don't have to keep deciding all day.</p>
      </div>
      <div className="space-y-6 px-5 py-5 sm:px-6">
        <div className="space-y-2">
          <label htmlFor="plan-outcome" className="block font-display text-xl leading-snug">
            What would make today a win?
          </label>
          <Input
            id="plan-outcome"
            value={outcome}
            maxLength={300}
            autoFocus={!d.plan?.mainOutcome}
            placeholder="e.g. Login endpoint working, with tests"
            aria-invalid={!!error}
            onChange={(e) => setOutcome(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), submit())}
            className="h-12 text-base"
          />
          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">
            Key tasks <span className="font-normal text-muted">- pick up to three ({picked.length}/3)</span>
          </p>
          {open.isPending ? (
            <Skeleton className="h-20" />
          ) : (
            <div className="flex flex-wrap gap-2">
              {options.map((t) => {
                const on = picked.includes(t.id);
                const idx = picked.indexOf(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={on}
                    disabled={!on && picked.length >= 3}
                    onClick={() => toggle(t.id)}
                    className={cn(
                      "inline-flex max-w-full cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                      on ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2",
                    )}
                  >
                    {on ? (
                      <span className="flex size-4 items-center justify-center rounded-full bg-accent-fg/20 text-[10px] font-bold">{idx + 1}</span>
                    ) : (
                      <Plus className="size-3.5 shrink-0" aria-hidden />
                    )}
                    <span className="truncate">{t.title}</span>
                  </button>
                );
              })}
              {options.length === 0 && <p className="text-sm text-muted">No open tasks yet - add one below.</p>}
            </div>
          )}
          <form onSubmit={addTask} className="flex gap-2 pt-1">
            <Input value={newTask} maxLength={200} onChange={(e) => setNewTask(e.target.value)} placeholder="Add a new task for today…" aria-label="New task" />
            <Button type="submit" variant="outline" loading={adding} disabled={!newTask.trim()}>
              Add
            </Button>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="accent" size="lg" loading={commit.isPending} onClick={submit}>
            <Check /> Set my day
          </Button>
          {onCancel && (
            <Button variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Link to="/planner" className="ml-auto text-sm text-muted hover:text-fg hover:underline">
            Time blocks &amp; more options
          </Link>
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- next step (the one obvious action)

/** Starts a focus session straight away with the user's defaults - one tap from Today to working. */
function useQuickFocus() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const settings = useAuth((s) => s.user?.settings);
  const [busy, setBusy] = useState<string | null>(null);
  async function start(opts: { key: string; taskId?: string | null; intention: string; minutes?: number }) {
    setBusy(opts.key);
    try {
      const s = await http.post<FocusSession>("/focus/sessions", {
        taskId: opts.taskId ?? null,
        intention: opts.intention.slice(0, 300),
        mode: "TIMER",
        plannedMinutes: opts.minutes ?? settings?.defaultFocusMinutes ?? 25,
        breakMinutes: settings?.defaultBreakMinutes ?? 5,
        sound: settings?.focusSound ?? "NONE",
        ritualDone: false,
        depth: "DEEP",
      });
      qc.setQueryData(["focus", "current"], s);
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      navigate("/focus");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) navigate("/focus");
      else toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }
  return { start, busy, defaultMinutes: settings?.defaultFocusMinutes ?? 25 };
}

function NextStep({ d, hour }: { d: DashboardData; hour: number }) {
  const focus = useQuickFocus();
  const done = useAction((id: string) => http.post(`/tasks/${id}/status`, { status: "DONE" }), {
    invalidate: INVALIDATE_ALL,
    success: "Done. That's real progress.",
  });

  if (d.liveFocus) {
    return (
      <HeroCard eyebrow="In progress" icon={<Timer />}>
        <p className="font-display text-2xl leading-snug">{d.liveFocus.intention || d.liveFocus.taskTitle || "Focus session"}</p>
        <div className="mt-5">
          <Button variant="accent" size="lg" asChild>
            <Link to="/focus">
              <Timer /> Back to your session
            </Link>
          </Button>
        </div>
      </HeroCard>
    );
  }

  const next = d.priorities.find((t) => t.status !== "DONE");
  const allDone = d.priorities.length > 0 && !next;

  if ((allDone || hour >= 20) && !d.eveningReviewDone && hour >= 17) {
    return (
      <HeroCard eyebrow="Step 3 · Close the day" icon={<Moon />} tone="info">
        <p className="font-display text-2xl leading-snug">{allDone ? "Key tasks done. Close the loop." : "Time to wind down."}</p>
        <p className="mt-1 text-sm text-muted">Two minutes: what went well, what to adjust, and tomorrow's first step. Then you're off.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="accent" size="lg" asChild>
            <Link to="/review/daily">
              <Moon /> Close the day
            </Link>
          </Button>
        </div>
      </HeroCard>
    );
  }

  if (next) {
    return (
      <HeroCard eyebrow="Your next step" icon={<Target />}>
        {d.resumeHint && d.resumeHint.taskId === next.id && (
          <p className="mb-2 flex items-start gap-1.5 text-sm text-accent-strong">
            <CornerDownRight className="mt-0.5 size-4 shrink-0" aria-hidden /> Last time: {d.resumeHint.parkNote}
          </p>
        )}
        <p className="font-display text-2xl leading-snug">{next.title}</p>
        <p className="mt-1 text-sm text-muted">
          Toward today's win: <span className="text-fg">{d.plan?.mainOutcome}</span>
          {next.estimateMinutes ? ` · about ${minutes(next.estimateMinutes)}` : ""}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button
            variant="accent"
            size="lg"
            loading={focus.busy === "main"}
            disabled={!!focus.busy}
            onClick={() => focus.start({ key: "main", taskId: next.id, intention: next.title })}
          >
            <Play /> Start {focus.defaultMinutes}-min focus
          </Button>
          <Button
            variant="secondary"
            size="lg"
            loading={focus.busy === "tiny"}
            disabled={!!focus.busy}
            onClick={() => focus.start({ key: "tiny", taskId: next.id, intention: `Just start: ${next.title}`, minutes: 2 })}
            title="Too big to start? Do two minutes. Starting is the hard part."
          >
            <Sprout /> Just 2 minutes
          </Button>
          <Button variant="ghost" loading={done.isPending} onClick={() => done.mutate(next.id)}>
            <Check /> Mark done
          </Button>
          <Link to={`/focus?task=${next.id}`} className="text-sm text-muted hover:text-fg hover:underline">
            Other options
          </Link>
        </div>
      </HeroCard>
    );
  }

  return (
    <HeroCard eyebrow={allDone ? "All key tasks done" : "Today's win"} icon={allDone ? <Trophy /> : <Target />} tone={allDone ? "success" : "accent"}>
      <p className="font-display text-2xl leading-snug">{d.plan?.mainOutcome}</p>
      <p className="mt-1 text-sm text-muted">
        {allDone ? "That's a good day's work. Rest counts too - or keep going if you have energy." : "No key tasks picked. Work straight on the win."}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          variant={allDone ? "secondary" : "accent"}
          size="lg"
          loading={focus.busy === "win"}
          disabled={!!focus.busy}
          onClick={() => focus.start({ key: "win", intention: d.plan?.mainOutcome ?? "Focus session" })}
        >
          <Play /> {allDone ? "One more focus session" : `Start ${focus.defaultMinutes}-min focus`}
        </Button>
      </div>
    </HeroCard>
  );
}

function HeroCard({
  eyebrow,
  icon,
  tone = "accent",
  children,
}: {
  eyebrow: string;
  icon: React.ReactNode;
  tone?: "accent" | "info" | "success";
  children: React.ReactNode;
}) {
  const tones = {
    accent: "bg-accent-soft text-accent-strong",
    info: "bg-info-soft text-info",
    success: "bg-success-soft text-success",
  };
  return (
    <Card className="relative overflow-hidden p-5 sm:p-7">
      <div className="flex items-start gap-4">
        <span className={cn("hidden size-12 shrink-0 items-center justify-center rounded-2xl sm:flex [&_svg]:size-6", tones[tone])} aria-hidden>
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-accent-strong">{eyebrow}</p>
          {children}
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- key tasks

function KeyTasks({ d, onEdit }: { d: DashboardData; onEdit: () => void }) {
  const done = useAction((id: string) => http.post(`/tasks/${id}/status`, { status: "DONE" }), {
    invalidate: INVALIDATE_ALL,
    success: "Nice - key task done",
  });
  return (
    <Card className="pb-5">
      <CardHeader
        title="Today's plan"
        description={<>Win: <span className="text-fg">{d.plan?.mainOutcome}</span></>}
        action={
          <Button variant="ghost" size="sm" onClick={onEdit}>
            <Pencil /> Edit
          </Button>
        }
      />
      {d.priorities.length === 0 ? (
        <p className="px-5 pt-3 text-sm text-muted">
          No key tasks. That's fine - or{" "}
          <button type="button" onClick={onEdit} className="cursor-pointer font-medium text-accent-strong hover:underline">
            pick up to three
          </button>
          .
        </p>
      ) : (
        <ul className="space-y-2 px-5 pt-4">
          {d.priorities.map((t, i) => {
            const isDone = t.status === "DONE";
            return (
              <li key={t.id} className="flex items-center gap-3 rounded-2xl border border-border px-3 py-2.5">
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
    </Card>
  );
}

// ---------------------------------------------------------------- focus stat

function FocusStat({ d }: { d: DashboardData }) {
  const planned = d.plan?.plannedFocusMinutes ?? 0;
  const pct = planned > 0 ? (d.focusDoneMinutes / planned) * 100 : 0;
  return (
    <Card className="p-5">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm text-muted">Focus today</p>
        <Link to="/focus/history" className="text-xs text-muted hover:text-fg hover:underline">
          Sessions
        </Link>
      </div>
      <p className="mt-1 font-display text-3xl font-semibold tabular">
        {minutes(d.focusDoneMinutes)}
        {planned > 0 && <span className="ml-1 text-base font-normal text-muted">/ {minutes(planned)}</span>}
      </p>
      {planned > 0 && <ProgressBar className="mt-3" value={pct} label="Focus time against plan" />}
      {!d.liveFocus && (
        <Button variant="outline" size="sm" className="mt-4 w-full" asChild>
          <Link to="/focus">
            <Timer /> Start a session
          </Link>
        </Button>
      )}
      <Note className="mt-2">Time in focus sessions - your own rating says how it went.</Note>
    </Card>
  );
}

// ---------------------------------------------------------------- habits (grouped by time of day, one tap each)

function HabitsToday() {
  const q = useQuery({ queryKey: ["habits"], queryFn: fetchHabits });
  const [target, setTarget] = useState<LogTarget | null>(null);
  if (q.isPending) return <Skeleton className="h-48 rounded-3xl" />;
  if (q.isError || !q.data) return <Card><ErrorState message="Couldn't load habits." onRetry={() => q.refetch()} /></Card>;
  const due = q.data.habits.filter((h) => h.status === "ACTIVE" && (h.dueToday || h.todayStatus));
  return (
    <Card className="pb-5">
      <CardHeader
        title="Habits"
        description={due.length ? `${q.data.doneToday} of ${q.data.dueToday} kept today` : undefined}
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link to="/habits">All habits</Link>
          </Button>
        }
      />
      {due.length === 0 ? (
        <EmptyState
          className="py-8"
          icon={<Sparkles />}
          title={q.data.habits.length ? "Nothing due today" : "No habits yet"}
          description={q.data.habits.length ? "A free day for your habits." : "Add one small thing you'll do after something you already do - like your morning tea."}
          action={
            !q.data.habits.length && (
              <Button variant="outline" size="sm" asChild>
                <Link to="/habits/new">Add a habit</Link>
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-4 px-5 pt-4">
          {DAY_PARTS.map((part) => {
            const rows = due.filter((h) => dayPart(h) === part.key);
            if (!rows.length) return null;
            return (
              <section key={part.key} aria-label={part.label}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">{part.label}</h3>
                <ul className="space-y-2">
                  {rows.map((h) => (
                    <HabitCheckRow key={h.id} h={h} date={q.data.date} onOpen={setTarget} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      <LogDialog target={target} onClose={() => setTarget(null)} />
    </Card>
  );
}

// ---------------------------------------------------------------- now / next block (advanced)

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

  const [why, setWhy] = useState(false);

  if (!rec) {
    return (
      <Link to="/coach" className="flex items-center gap-3 rounded-3xl border border-border bg-surface p-4 transition-colors hover:bg-surface-2">
        <Lightbulb className="size-5 shrink-0 text-spark" aria-hidden />
        <span className="min-w-0 flex-1 text-sm">
          <span className="block font-medium">Stuck on something?</span>
          <span className="block text-xs text-muted">The coach suggests one small change at a time.</span>
        </span>
        <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden />
      </Link>
    );
  }

  return (
    <Card className="p-5">
      <div className="flex items-center gap-2">
        <Lightbulb className="size-4 text-spark" aria-hidden />
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">One small suggestion</p>
      </div>
      <h2 className="mt-2 text-base font-semibold leading-snug">{rec.title}</h2>
      <p className="mt-1 text-sm text-muted">{rec.body}</p>
      <button
        type="button"
        onClick={() => setWhy((v) => !v)}
        aria-expanded={why}
        className="mt-2 inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-muted hover:text-fg"
      >
        <ChevronDown className={cn("size-3.5 transition-transform", why && "rotate-180")} aria-hidden /> Why this?
      </button>
      <dl className={cn("mt-3 space-y-3 text-sm", !why && "hidden")}>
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
