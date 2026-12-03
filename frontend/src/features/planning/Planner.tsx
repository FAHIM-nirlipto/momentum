import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Lightbulb,
  ListTodo,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ApiError, errorMessage, http } from "@/lib/api";
import type { BlockKind, BlockStatus, GoalList, PlanDay, Task, TaskStatus, TimeBlock } from "@/lib/types";
import { useAction, useNow } from "@/lib/hooks";
import { addDays, dateLabel, isoDate, label, minuteToTime, minutes, shortDate, timeAgo, timeToMinute } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, Pill, Segmented, Select, Skeleton, Spinner, Switch } from "@/components/ui/misc";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note } from "@/components/layout/Shared";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------- local request types (mirror PlanningDtos)

interface PlanRequest {
  mainOutcome: string | null;
  priority1TaskId: string | null;
  priority2TaskId: string | null;
  priority3TaskId: string | null;
  plannedFocusMinutes: number;
  restNote: string | null;
  intention: string | null;
}

interface TaskRequest {
  title: string;
  notes: string | null;
  goalId: string | null;
  milestoneId: string | null;
  categoryId: string | null;
  priority: number;
  estimateMinutes: number | null;
  dueDate: string | null;
  scheduledDate: string | null;
}

interface BlockRequest {
  startMinute: number;
  endMinute: number;
  kind: BlockKind;
  label: string;
  taskId: string | null;
}

const BLOCK_KINDS: BlockKind[] = ["TASK", "FOCUS", "HABIT", "LEARNING", "BREAK", "REST", "PERSONAL", "UNAVAILABLE"];
const KIND_TONE: Record<BlockKind, string> = {
  TASK: "bg-accent-soft text-accent-strong",
  FOCUS: "bg-accent-soft text-accent-strong",
  HABIT: "bg-success-soft text-success",
  LEARNING: "bg-info-soft text-info",
  BREAK: "bg-spark-soft text-spark",
  REST: "bg-spark-soft text-spark",
  PERSONAL: "bg-surface-2 text-muted",
  UNAVAILABLE: "bg-surface-2 text-muted",
};
const STATUS_TONE: Record<BlockStatus, string> = {
  PLANNED: "bg-surface-2 text-muted",
  STARTED: "bg-accent-soft text-accent-strong",
  DONE: "bg-success-soft text-success",
  PARTLY: "bg-info-soft text-info",
  SKIPPED: "bg-surface-2 text-muted",
  RESCHEDULED: "bg-surface-2 text-muted",
  UNAVAILABLE: "bg-surface-2 text-muted",
};
const PRIORITY_LABEL: Record<number, string> = { 1: "High", 2: "Medium", 3: "Low" };
const PRIORITY_TONE: Record<number, string> = { 1: "bg-accent-soft text-accent-strong", 2: "bg-surface-2 text-fg", 3: "bg-surface-2 text-muted" };

const PLAN_INVALIDATE = [["plan"], ["dashboard"], ["tasks"]];

function fieldErrors(err: unknown): Record<string, string> {
  return err instanceof ApiError ? err.fields : {};
}

/** Estimate scaled by the server's personal multiplier (display only), rounded to 5 minutes. */
function adjusted(estimate: number | null, multiplier: number | null): number | null {
  if (!estimate || multiplier == null) return null;
  return Math.max(5, Math.round((estimate * multiplier) / 5) * 5);
}

function fmtMultiplier(m: number) {
  return Number(m).toFixed(1).replace(/\.0$/, "");
}

// ---------------------------------------------------------------- screen

export default function Planner() {
  const { date: dateParam } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const key = dateParam ? ["plan", dateParam] : ["plan", "today"];
  const q = useQuery({
    queryKey: key,
    queryFn: () => (dateParam ? http.get<PlanDay>(`/plans/day/${dateParam}`) : http.get<PlanDay>("/plans/today")),
  });
  const setDay = (d: PlanDay) => qc.setQueryData(key, d);

  const date = q.data?.date ?? dateParam ?? isoDate();
  const isToday = date === isoDate();

  const go = (d: string) => navigate(d === isoDate() ? "/planner" : `/planner/${d}`);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isToday ? "Today" : date < isoDate() ? "Looking back" : "Planning ahead"}
        title={dateLabel(date)}
        description="Choose one highlight, up to three priorities, and give your hours a shape. Adjust as the day changes."
        actions={
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" aria-label="Previous day" onClick={() => go(addDays(date, -1))}>
              <ChevronLeft />
            </Button>
            <Button variant={isToday ? "secondary" : "outline"} size="sm" onClick={() => navigate("/planner")} disabled={isToday && !dateParam}>
              Today
            </Button>
            <Button variant="outline" size="icon-sm" aria-label="Next day" onClick={() => go(addDays(date, 1))}>
              <ChevronRight />
            </Button>
          </div>
        }
      />

      {q.isPending ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-4">
            <Skeleton className="h-96 rounded-3xl" />
            <Skeleton className="h-64 rounded-3xl" />
          </div>
          <Skeleton className="h-96 rounded-3xl" />
        </div>
      ) : q.isError || !q.data ? (
        <Card>
          <ErrorState message={errorMessage(q.error, "We couldn't load this day.")} onRetry={() => q.refetch()} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-4">
            {q.data.warnings.length > 0 && (
              <Card className="border-warning/30 bg-warning-soft p-5" role="status">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
                  <div className="space-y-1.5">
                    <p className="font-semibold">A gentle reality check</p>
                    <ul className="space-y-1 text-sm">
                      {q.data.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </Card>
            )}
            {q.data.yesterdayImprove && (
              <Card className="flex items-start gap-3 bg-info-soft p-4">
                <Lightbulb className="mt-0.5 size-5 shrink-0 text-info" aria-hidden />
                <p className="text-sm">
                  <span className="font-semibold">From yesterday's review: </span>
                  {q.data.yesterdayImprove}
                </p>
              </Card>
            )}
            {q.data.estimate?.multiplier != null && (
              <Card className="flex items-start gap-3 p-4">
                <CalendarClock className="mt-0.5 size-5 shrink-0 text-accent-strong" aria-hidden />
                <div className="text-sm">
                  <p>
                    Your tasks usually take about <span className="font-semibold">×{fmtMultiplier(q.data.estimate.multiplier)}</span> your estimate
                    <span className="text-muted"> (based on {q.data.estimate.samples} finished tasks)</span>.
                  </p>
                  <p className="mt-1 text-[13px] text-muted">
                    Almost everyone underestimates. Planning with your own track record gives a calmer, more realistic day.
                  </p>
                </div>
              </Card>
            )}
            <PlanForm day={q.data} onDay={setDay} />
            <Timeline day={q.data} onDay={setDay} isToday={isToday} />
          </div>
          <TaskInbox date={date} />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- morning plan form

function PlanForm({ day, onDay }: { day: PlanDay; onDay: (d: PlanDay) => void }) {
  const open = useQuery({ queryKey: ["tasks", "OPEN"], queryFn: () => http.get<Task[]>("/tasks", { view: "OPEN" }) });
  const plan = day.plan;
  const empty = { mainOutcome: "", p: ["", "", ""], focus: 120, rest: "", intention: "" };
  const [form, setForm] = useState(empty);

  useEffect(() => {
    setForm(
      plan
        ? {
            mainOutcome: plan.mainOutcome ?? "",
            p: [plan.priority1TaskId ?? "", plan.priority2TaskId ?? "", plan.priority3TaskId ?? ""],
            focus: plan.plannedFocusMinutes,
            rest: plan.restNote ?? "",
            intention: plan.intention ?? "",
          }
        : empty,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day.date, plan?.id, plan?.updatedAt]);

  const save = useAction(
    (commit: boolean) => {
      const ids = form.p.filter(Boolean);
      const body: PlanRequest = {
        mainOutcome: form.mainOutcome.trim() || null,
        priority1TaskId: ids[0] ?? null,
        priority2TaskId: ids[1] ?? null,
        priority3TaskId: ids[2] ?? null,
        plannedFocusMinutes: Math.max(0, Math.min(960, Math.round(form.focus || 0))),
        restNote: form.rest.trim() || null,
        intention: form.intention.trim() || null,
      };
      return http.put<PlanDay>(`/plans/day/${day.date}${commit ? "?commit=true" : ""}`, body);
    },
    {
      invalidate: PLAN_INVALIDATE,
      success: (d) => (d.plan?.committedAt ? "Plan saved. You've got this." : "Draft saved"),
      onSuccess: (d) => onDay(d),
    },
  );
  const draft = useAction(() => http.post<PlanDay>(`/plans/day/${day.date}/draft`), {
    invalidate: PLAN_INVALIDATE,
    success: "Draft ready - review it and commit when it feels right",
    onSuccess: (d) => onDay(d),
  });

  const errs = fieldErrors(save.error);
  const committed = !!plan?.committedAt;

  // options: open tasks + already-chosen priorities (which may be done now)
  const options = useMemo(() => {
    const map = new Map<string, Task>();
    (open.data ?? []).forEach((t) => map.set(t.id, t));
    day.priorities.forEach((t) => map.set(t.id, t));
    return [...map.values()];
  }, [open.data, day.priorities]);

  const setP = (i: number, v: string) => setForm((f) => ({ ...f, p: f.p.map((x, j) => (j === i ? v : x)) }));

  const multiplier = day.estimate?.multiplier ?? null;
  const chosenTasks = form.p.map((id) => (id ? options.find((t) => t.id === id) : undefined)).filter((t): t is Task => !!t && t.status !== "DONE");
  const plannedTotal = chosenTasks.reduce((a, t) => a + (t.estimateMinutes ?? 0), 0);
  const adjustedTotal = chosenTasks.reduce((a, t) => a + (adjusted(t.estimateMinutes, multiplier) ?? 0), 0);

  return (
    <Card className="pb-5">
      <CardHeader
        title="Morning plan"
        description={
          committed
            ? `Committed ${timeAgo(plan!.committedAt)} · you can still adjust it`
            : plan?.source === "DRAFT"
              ? "Suggested draft - change anything, then commit"
              : plan
                ? "Saved as draft"
                : "Nothing planned yet"
        }
        action={
          committed ? (
            <Pill className="bg-success-soft text-success">Committed</Pill>
          ) : plan ? (
            <Pill className="bg-surface-2 text-muted">Draft</Pill>
          ) : undefined
        }
      />
      <form
        className="space-y-5 px-5 pt-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(!committed);
        }}
      >
        <Field label="Today's highlight (main outcome)" htmlFor="plan-outcome" error={errs.mainOutcome} hint="If only one thing gets done today, what should it be?">
          <Input
            id="plan-outcome"
            maxLength={300}
            value={form.mainOutcome}
            placeholder="e.g. Working login endpoint with tests"
            onChange={(e) => setForm({ ...form, mainOutcome: e.target.value })}
            aria-invalid={!!errs.mainOutcome}
          />
        </Field>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Top priorities (up to 3)</legend>
          {open.isPending ? (
            <Spinner className="py-2" />
          ) : open.isError ? (
            <ErrorState message="Couldn't load your open tasks." onRetry={() => open.refetch()} />
          ) : options.length === 0 ? (
            <p className="text-sm text-muted">No open tasks yet - add some in the task list, then pick them here.</p>
          ) : (
            [0, 1, 2].map((i) => {
              const chosen = form.p[i] ? options.find((t) => t.id === form.p[i]) : undefined;
              const adj = chosen ? adjusted(chosen.estimateMinutes, multiplier) : null;
              return (
                <div key={i} className="space-y-1">
                  <Select aria-label={`Priority ${i + 1}`} value={form.p[i]} onChange={(e) => setP(i, e.target.value)}>
                    <option value="">{i === 0 ? "Choose your first priority" : "Optional"}</option>
                    {options
                      .filter((t) => t.id === form.p[i] || !form.p.includes(t.id))
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                          {t.status === "DONE" ? " (done)" : ""}
                          {t.estimateMinutes ? ` · ${minutes(t.estimateMinutes)}` : ""}
                        </option>
                      ))}
                  </Select>
                  {chosen?.estimateMinutes && adj != null && (
                    <p className="pl-1 text-xs text-muted">
                      Estimated {minutes(chosen.estimateMinutes)} · <span className="font-medium text-fg">likely ~{minutes(adj)}</span> from your history
                    </p>
                  )}
                </div>
              );
            })
          )}
          {multiplier != null && plannedTotal > 0 && (
            <p className="text-xs text-muted">
              Priorities: {minutes(plannedTotal)} estimated · likely ~{minutes(adjustedTotal)} in practice.
            </p>
          )}
          {errs.priority1TaskId && (
            <p role="alert" className="text-[13px] text-danger">
              {errs.priority1TaskId}
            </p>
          )}
        </fieldset>

        <Field label="Planned focus time" htmlFor="plan-focus" error={errs.plannedFocusMinutes} hint={`${minutes(form.focus)} of deep work. Realistic beats heroic.`}>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id="plan-focus"
              type="number"
              min={0}
              max={960}
              step={15}
              className="w-28"
              value={form.focus}
              onChange={(e) => setForm({ ...form, focus: Number(e.target.value) })}
              aria-invalid={!!errs.plannedFocusMinutes}
            />
            <span className="text-sm text-muted">min</span>
            <div className="flex flex-wrap gap-1">
              {[60, 120, 180, 240].map((m) => (
                <Button key={m} type="button" size="sm" variant={form.focus === m ? "secondary" : "ghost"} onClick={() => setForm({ ...form, focus: m })}>
                  {m / 60} h
                </Button>
              ))}
            </div>
          </div>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Rest & personal time" htmlFor="plan-rest" error={errs.restNote}>
            <Input id="plan-rest" maxLength={300} value={form.rest} placeholder="e.g. Walk after lunch, dinner with family" onChange={(e) => setForm({ ...form, rest: e.target.value })} />
          </Field>
          <Field label="Intention" htmlFor="plan-intention" error={errs.intention}>
            <Input id="plan-intention" maxLength={300} value={form.intention} placeholder="e.g. Start before checking messages" onChange={(e) => setForm({ ...form, intention: e.target.value })} />
          </Field>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          {committed ? (
            <Button type="submit" variant="accent" loading={save.isPending}>
              Save changes
            </Button>
          ) : (
            <>
              <Button type="submit" variant="accent" loading={save.isPending && save.variables === true} disabled={save.isPending}>
                <CheckCircle2 /> Commit plan
              </Button>
              <Button type="button" variant="outline" loading={save.isPending && save.variables === false} disabled={save.isPending} onClick={() => save.mutate(false)}>
                Save draft
              </Button>
            </>
          )}
          <Button type="button" variant="ghost" loading={draft.isPending} disabled={committed} onClick={() => draft.mutate()}>
            <Sparkles /> Draft from what's open
          </Button>
        </div>
        <Note>
          {committed
            ? "Your plan is committed, so a suggested draft won't replace it."
            : "\"Draft from what's open\" fills the plan from unfinished priorities, due tasks and your recent focus average. It never overwrites a committed plan."}
        </Note>
      </form>
    </Card>
  );
}

// ---------------------------------------------------------------- hourly timeline

function Timeline({ day, onDay, isToday }: { day: PlanDay; onDay: (d: PlanDay) => void; isToday: boolean }) {
  const navigate = useNavigate();
  const now = useNow(60_000);
  const nowDate = new Date(now);
  const nowMinute = nowDate.getHours() * 60 + nowDate.getMinutes();
  const [edit, setEdit] = useState<TimeBlock | "new" | null>(null);
  const [checkIn, setCheckIn] = useState<TimeBlock | null>(null);
  const [del, setDel] = useState<TimeBlock | null>(null);

  const start = useAction((b: TimeBlock) => http.post<PlanDay>(`/plans/blocks/${b.id}/status`, { status: "STARTED" }), {
    invalidate: PLAN_INVALIDATE,
    onSuccess: (d, b) => {
      onDay(d);
      navigate(b.taskId ? `/focus?task=${b.taskId}` : "/focus");
    },
  });
  const remove = useAction((b: TimeBlock) => http.del<PlanDay>(`/plans/blocks/${b.id}`), {
    invalidate: PLAN_INVALIDATE,
    success: "Block removed",
    onSuccess: (d) => {
      onDay(d);
      setDel(null);
    },
  });

  const blocks = day.blocks;
  const last = blocks.filter((b) => b.status !== "RESCHEDULED").at(-1);

  return (
    <Card className="pb-5">
      <CardHeader
        title="Hourly timeline"
        description={
          day.focusDoneMinutes > 0
            ? `${minutes(day.focusDoneMinutes)} in focus sessions so far`
            : "Give important work a time. Check in on each block as you go."
        }
        action={
          <Button size="sm" variant="outline" onClick={() => setEdit("new")}>
            <Plus /> Add block
          </Button>
        }
      />
      {blocks.length === 0 ? (
        <EmptyState
          className="py-10"
          icon={<CalendarClock />}
          title="No time blocks yet"
          description="Blocks are optional. Many people block just their focus time and a break."
          action={
            <Button variant="accent" size="sm" onClick={() => setEdit("new")}>
              <Plus /> Add your first block
            </Button>
          }
        />
      ) : (
        <ol className="space-y-2 px-5 pt-4">
          {blocks.map((b) => {
            const current = isToday && b.startMinute <= nowMinute && b.endMinute > nowMinute && b.status !== "RESCHEDULED";
            const past = isToday && b.endMinute <= nowMinute;
            const open = b.status === "PLANNED" || b.status === "STARTED";
            const faded = b.status === "RESCHEDULED";
            return (
              <li
                key={b.id}
                className={cn(
                  "rounded-2xl border border-border p-3 sm:p-4",
                  current && "border-accent bg-accent-soft/40",
                  faded && "opacity-60",
                )}
              >
                <div className="flex items-start gap-3">
                  <div className="w-14 shrink-0 text-xs tabular text-muted sm:w-16">
                    <div className="font-semibold text-fg">{minuteToTime(b.startMinute)}</div>
                    <div>{minuteToTime(b.endMinute)}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Pill className={KIND_TONE[b.kind]}>{label(b.kind)}</Pill>
                      {b.status !== "PLANNED" && <Pill className={STATUS_TONE[b.status]}>{label(b.status)}</Pill>}
                      {current && <Pill className="bg-accent text-accent-fg">Now</Pill>}
                    </div>
                    <p className={cn("mt-1 font-medium", faded && "line-through")}>{b.label}</p>
                    {b.taskTitle && <p className="truncate text-xs text-muted">Task: {b.taskTitle}</p>}
                    {b.reviewNote && <p className="mt-1 text-xs italic text-muted">"{b.reviewNote}"</p>}
                  </div>
                  <div className="flex shrink-0 gap-0.5">
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${b.label}`} onClick={() => setEdit(b)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Delete ${b.label}`} onClick={() => setDel(b)}>
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                {!faded && (
                  <div className="mt-3 flex flex-wrap gap-2 sm:pl-[76px]">
                    {b.status === "PLANNED" && (
                      <Button size="sm" variant={current ? "accent" : "outline"} loading={start.isPending && start.variables?.id === b.id} onClick={() => start.mutate(b)}>
                        <Play /> Start now
                      </Button>
                    )}
                    <Button size="sm" variant={open && past ? "secondary" : "ghost"} onClick={() => setCheckIn(b)}>
                      {open ? (past ? "How did it go?" : "Check in") : "Update check-in"}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <Note className="px-5 pt-3">Overlapping blocks aren't allowed. Rescheduled blocks stay visible (faded) so you can see how the day really went.</Note>

      <BlockDialog
        date={day.date}
        block={edit === "new" ? null : edit}
        open={edit !== null}
        defaultStart={last ? last.endMinute : isToday ? Math.min(1380, Math.ceil(nowMinute / 30) * 30) : 9 * 60}
        onClose={() => setEdit(null)}
        onDay={onDay}
      />
      <CheckInDialog block={checkIn} onClose={() => setCheckIn(null)} onDay={onDay} />
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title="Remove this block?"
        description={del ? `"${del.label}" (${minuteToTime(del.startMinute)}–${minuteToTime(del.endMinute)}) will be removed from the timeline.` : undefined}
        confirmLabel="Remove"
        loading={remove.isPending}
        onConfirm={() => del && remove.mutate(del)}
      />
    </Card>
  );
}

function BlockDialog({
  date,
  block,
  open,
  defaultStart,
  onClose,
  onDay,
}: {
  date: string;
  block: TimeBlock | null;
  open: boolean;
  defaultStart: number;
  onClose: () => void;
  onDay: (d: PlanDay) => void;
}) {
  const tasks = useQuery({ queryKey: ["tasks", "OPEN"], queryFn: () => http.get<Task[]>("/tasks", { view: "OPEN" }), enabled: open });
  const [f, setF] = useState({ start: "09:00", end: "10:00", kind: "FOCUS" as BlockKind, label: "", taskId: "" });

  useEffect(() => {
    if (!open) return;
    if (block) {
      setF({ start: minuteToTime(block.startMinute), end: minuteToTime(Math.min(block.endMinute, 1439)), kind: block.kind, label: block.label, taskId: block.taskId ?? "" });
    } else {
      const s = Math.min(defaultStart, 1380);
      setF({ start: minuteToTime(s), end: minuteToTime(Math.min(s + 60, 1439)), kind: "FOCUS", label: "", taskId: "" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, block?.id]);

  const save = useAction(
    () => {
      const taskTitle = tasks.data?.find((t) => t.id === f.taskId)?.title;
      const body: BlockRequest = {
        startMinute: timeToMinute(f.start),
        endMinute: f.end === "00:00" ? 1440 : timeToMinute(f.end),
        kind: f.kind,
        label: f.label.trim() || taskTitle || label(f.kind),
        taskId: f.taskId || null,
      };
      return block ? http.put<PlanDay>(`/plans/blocks/${block.id}`, body) : http.post<PlanDay>(`/plans/day/${date}/blocks`, body);
    },
    {
      invalidate: PLAN_INVALIDATE,
      success: block ? "Block updated" : "Block added",
      onSuccess: (d) => {
        onDay(d);
        onClose();
      },
    },
  );
  const errs = fieldErrors(save.error);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>{block ? "Edit block" : "Add a time block"}</DialogTitle>
          <DialogDescription>{dateLabel(date)}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4 overflow-y-auto px-5 pb-5 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start" htmlFor="blk-start" error={errs.startMinute}>
              <Input id="blk-start" type="time" required value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} aria-invalid={!!errs.startMinute} />
            </Field>
            <Field label="End" htmlFor="blk-end" error={errs.endMinute}>
              <Input id="blk-end" type="time" required value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} aria-invalid={!!errs.endMinute} />
            </Field>
          </div>
          <Field label="Kind" htmlFor="blk-kind" error={errs.kind}>
            <Select id="blk-kind" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as BlockKind })}>
              {BLOCK_KINDS.map((k) => (
                <option key={k} value={k}>
                  {label(k)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Label" htmlFor="blk-label" error={errs.label} hint="Leave empty to use the task name or kind.">
            <Input id="blk-label" maxLength={160} value={f.label} placeholder="e.g. Deep work: login endpoint" onChange={(e) => setF({ ...f, label: e.target.value })} />
          </Field>
          <Field label="Linked task (optional)" htmlFor="blk-task" error={errs.taskId}>
            <Select id="blk-task" value={f.taskId} onChange={(e) => setF({ ...f, taskId: e.target.value })}>
              <option value="">No task</option>
              {block?.taskId && !tasks.data?.some((t) => t.id === block.taskId) && <option value={block.taskId}>{block.taskTitle ?? "Current task"}</option>}
              {(tasks.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          </Field>
          {save.isError && Object.keys(errs).length === 0 && (
            <p role="alert" className="text-sm text-danger">
              {errorMessage(save.error)}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={save.isPending}>
              {block ? "Save" : "Add block"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type CheckInStatus = "DONE" | "PARTLY" | "SKIPPED" | "UNAVAILABLE" | "RESCHEDULED";

function CheckInDialog({ block, onClose, onDay }: { block: TimeBlock | null; onClose: () => void; onDay: (d: PlanDay) => void }) {
  const [status, setStatus] = useState<CheckInStatus>("DONE");
  const [note, setNote] = useState("");
  const [time, setTime] = useState("");
  const [toDate, setToDate] = useState("");

  useEffect(() => {
    if (!block) return;
    setStatus(block.status === "DONE" || block.status === "PARTLY" || block.status === "SKIPPED" || block.status === "UNAVAILABLE" ? block.status : "DONE");
    setNote(block.reviewNote ?? "");
    setTime(minuteToTime(Math.min(1380, block.endMinute + 30)));
    setToDate(block.date);
  }, [block]);

  const save = useAction(
    () =>
      http.post<PlanDay>(`/plans/blocks/${block!.id}/status`, {
        status,
        reviewNote: note.trim() || null,
        rescheduleToMinute: status === "RESCHEDULED" ? timeToMinute(time) : null,
        rescheduleToDate: status === "RESCHEDULED" && toDate && toDate !== block!.date ? toDate : null,
      }),
    {
      invalidate: PLAN_INVALIDATE,
      success: status === "RESCHEDULED" ? "Moved - a fresh block is waiting" : "Checked in. Thanks for being honest with yourself.",
      onSuccess: (d) => {
        onDay(d);
        onClose();
      },
    },
  );
  const errs = fieldErrors(save.error);

  return (
    <Dialog open={!!block} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>How did this block go?</DialogTitle>
          <DialogDescription>
            {block && `${minuteToTime(block.startMinute)}–${minuteToTime(block.endMinute)} · ${block.label}`}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4 overflow-y-auto px-5 pb-5 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Segmented<CheckInStatus>
            label="Outcome"
            value={status}
            onChange={setStatus}
            options={[
              { value: "DONE", label: "Done" },
              { value: "PARTLY", label: "Partly" },
              { value: "SKIPPED", label: "Skipped" },
              { value: "UNAVAILABLE", label: "Wasn't available" },
              { value: "RESCHEDULED", label: "Reschedule" },
            ]}
          />
          {status === "RESCHEDULED" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="New start time" htmlFor="ci-time" error={errs.rescheduleToMinute ?? errs.startMinute} hint="Same length as before.">
                <Input id="ci-time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
              </Field>
              <Field label="Day" htmlFor="ci-date">
                <Input id="ci-date" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
              </Field>
            </div>
          )}
          <Field label="Short note (optional)" htmlFor="ci-note" error={errs.reviewNote} hint="What helped, or what got in the way? Plain facts, no judgement.">
            <Textarea id="ci-note" maxLength={500} className="min-h-20" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {save.isError && Object.keys(errs).length === 0 && (
            <p role="alert" className="text-sm text-danger">
              {errorMessage(save.error)}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={save.isPending}>
              Save check-in
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- task inbox

type View = "OPEN" | "TODAY" | "DONE";

function TaskInbox({ date }: { date: string }) {
  const [view, setView] = useState<View>("OPEN");
  const [editing, setEditing] = useState<Task | null>(null);
  const [del, setDel] = useState<Task | null>(null);
  const q = useQuery({ queryKey: ["tasks", view], queryFn: () => http.get<Task[]>("/tasks", { view }) });

  const toggle = useAction((t: Task) => http.post<Task>(`/tasks/${t.id}/status`, { status: t.status === "DONE" ? "TODO" : "DONE" }), {
    invalidate: [["tasks"], ["plan"], ["dashboard"], ["goal"], ["goals"]],
    success: (t) => (t.status === "DONE" ? "Done - nice work" : "Moved back to open"),
  });
  const remove = useAction((t: Task) => http.del(`/tasks/${t.id}`), {
    invalidate: [["tasks"], ["plan"], ["dashboard"], ["goal"], ["goals"]],
    success: "Task deleted",
    onSuccess: () => setDel(null),
  });

  return (
    <Card className="h-fit pb-5">
      <CardHeader title="Tasks" description="Capture everything here, then pick what matters today." />
      <div className="space-y-4 px-5 pt-4">
        <QuickAdd date={date} />
        <Segmented<View>
          label="Task view"
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: "OPEN", label: "Open" },
            { value: "TODAY", label: "Due today" },
            { value: "DONE", label: "Done" },
          ]}
        />
        {q.isPending ? (
          <div className="space-y-2">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : q.isError ? (
          <ErrorState message="Couldn't load tasks." onRetry={() => q.refetch()} />
        ) : q.data.length === 0 ? (
          <EmptyState
            className="py-8"
            icon={<ListTodo />}
            title={view === "DONE" ? "Nothing finished yet" : view === "TODAY" ? "Nothing due today" : "Your list is clear"}
            description={view === "DONE" ? "Finished tasks will collect here." : "Add a task above when something comes to mind."}
          />
        ) : (
          <ul className="divide-y divide-border">
            {q.data.map((t) => {
              const isDone = t.status === "DONE";
              return (
                <li key={t.id} className="flex items-start gap-2.5 py-2.5">
                  <button
                    type="button"
                    className="mt-0.5 cursor-pointer rounded-full text-muted hover:text-success disabled:opacity-50"
                    aria-label={isDone ? `Mark ${t.title} as not done` : `Mark ${t.title} done`}
                    disabled={toggle.isPending && toggle.variables?.id === t.id}
                    onClick={() => toggle.mutate(t)}
                  >
                    {isDone ? <CheckCircle2 className="size-5 text-success" /> : <Circle className="size-5" />}
                  </button>
                  <button type="button" className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => setEditing(t)}>
                    <p className={cn("text-sm font-medium", isDone && "text-muted line-through")}>{t.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <Pill className={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority] ?? t.priority}</Pill>
                      {t.status === "IN_PROGRESS" && <Pill className="bg-info-soft text-info">In progress</Pill>}
                      {(t.status === "SKIPPED" || t.status === "CANCELLED") && <Pill className="bg-surface-2 text-muted">{label(t.status)}</Pill>}
                      {t.estimateMinutes ? <span>~{minutes(t.estimateMinutes)}</span> : null}
                      {t.scheduledDate && <span>· {t.scheduledDate === date ? "this day" : shortDate(t.scheduledDate)}</span>}
                      {t.dueDate && <span>· due {shortDate(t.dueDate)}</span>}
                      {t.goalTitle && <span className="truncate">· {t.goalTitle}</span>}
                    </div>
                  </button>
                  <div className="flex shrink-0">
                    {!isDone && (
                      <Button variant="ghost" size="icon-sm" asChild>
                        <Link to={`/focus?task=${t.id}`} aria-label={`Focus on ${t.title}`}>
                          <Play />
                        </Link>
                      </Button>
                    )}
                    <Button variant="ghost" size="icon-sm" aria-label={`Delete ${t.title}`} onClick={() => setDel(t)}>
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <TaskDialog task={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title="Delete this task?"
        description={del ? `"${del.title}" will be deleted. Focus time already recorded stays in your history.` : undefined}
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => del && remove.mutate(del)}
      />
    </Card>
  );
}

function useGoalOptions(enabled = true) {
  return useQuery({ queryKey: ["goals"], queryFn: () => http.get<GoalList>("/goals"), enabled });
}

function QuickAdd({ date }: { date: string }) {
  const goals = useGoalOptions();
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("2");
  const [estimate, setEstimate] = useState("");
  const [schedule, setSchedule] = useState(true);
  const [goalId, setGoalId] = useState("");
  const [more, setMore] = useState(false);

  const add = useAction(
    () => {
      const body: TaskRequest = {
        title: title.trim(),
        notes: null,
        goalId: goalId || null,
        milestoneId: null,
        categoryId: null,
        priority: Number(priority),
        estimateMinutes: estimate ? Number(estimate) : null,
        dueDate: null,
        scheduledDate: schedule ? date : null,
      };
      return http.post<Task>("/tasks", body);
    },
    {
      invalidate: [["tasks"], ["plan"], ["dashboard"], ["goal"], ["goals"]],
      success: "Task added",
      onSuccess: () => {
        setTitle("");
        setEstimate("");
      },
    },
  );
  const errs = fieldErrors(add.error);

  return (
    <form
      className="space-y-2 rounded-2xl bg-surface-2 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) add.mutate();
      }}
    >
      <div className="flex gap-2">
        <Input aria-label="New task" placeholder="Add a task…" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!errs.title} />
        <Button type="submit" variant="accent" size="icon" aria-label="Add task" loading={add.isPending} disabled={!title.trim()}>
          {!add.isPending && <Plus />}
        </Button>
      </div>
      {errs.title && (
        <p role="alert" className="text-[13px] text-danger">
          Title {errs.title}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2 text-xs text-muted">
          <Switch checked={schedule} onCheckedChange={setSchedule} aria-label={`Schedule for ${shortDate(date)}`} />
          For {shortDate(date)}
        </label>
        <button type="button" className="cursor-pointer text-xs font-medium text-accent-strong hover:underline" onClick={() => setMore(!more)} aria-expanded={more}>
          {more ? "Fewer options" : "More options"}
        </button>
      </div>
      {more && (
        <div className="grid grid-cols-2 gap-2">
          <Select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} className="h-10 text-sm">
            <option value="1">High priority</option>
            <option value="2">Medium priority</option>
            <option value="3">Low priority</option>
          </Select>
          <Input aria-label="Estimate in minutes" type="number" min={1} max={1440} placeholder="Minutes" className="h-10 text-sm" value={estimate} onChange={(e) => setEstimate(e.target.value)} />
          <Select aria-label="Goal" value={goalId} onChange={(e) => setGoalId(e.target.value)} className="col-span-2 h-10 text-sm">
            <option value="">No goal</option>
            {(goals.data?.goals ?? [])
              .filter((g) => g.status === "ACTIVE")
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
          </Select>
        </div>
      )}
    </form>
  );
}

const TASK_STATUSES: TaskStatus[] = ["TODO", "IN_PROGRESS", "DONE", "SKIPPED", "CANCELLED"];

function TaskDialog({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const goals = useGoalOptions(!!task);
  const qc = useQueryClient();
  const [f, setF] = useState({ title: "", notes: "", priority: "2", estimate: "", due: "", scheduled: "", goalId: "", status: "TODO" as TaskStatus });

  useEffect(() => {
    if (!task) return;
    setF({
      title: task.title,
      notes: task.notes ?? "",
      priority: String(task.priority),
      estimate: task.estimateMinutes ? String(task.estimateMinutes) : "",
      due: task.dueDate ?? "",
      scheduled: task.scheduledDate ?? "",
      goalId: task.goalId ?? "",
      status: task.status,
    });
  }, [task]);

  const save = useAction(
    async () => {
      const t = task!;
      const body: TaskRequest = {
        title: f.title.trim(),
        notes: f.notes.trim() || null,
        goalId: f.goalId || null,
        milestoneId: f.goalId === t.goalId ? t.milestoneId : null,
        categoryId: t.categoryId,
        priority: Number(f.priority),
        estimateMinutes: f.estimate ? Number(f.estimate) : null,
        dueDate: f.due || null,
        scheduledDate: f.scheduled || null,
      };
      const updated = await http.put<Task>(`/tasks/${t.id}`, body);
      if (f.status !== t.status) return http.post<Task>(`/tasks/${t.id}/status`, { status: f.status });
      return updated;
    },
    {
      invalidate: [["tasks"], ["plan"], ["dashboard"], ["goal"], ["goals"]],
      success: "Task saved",
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: ["tasks"] });
        onClose();
      },
    },
  );
  const errs = fieldErrors(save.error);

  return (
    <Dialog open={!!task} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>Edit task</DialogTitle>
          {task && task.focusMinutes > 0 && <DialogDescription>{minutes(task.focusMinutes)} in focus sessions on this task</DialogDescription>}
        </DialogHeader>
        <form
          className="space-y-4 overflow-y-auto px-5 pb-5 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field label="Title" htmlFor="tk-title" error={errs.title}>
            <Input id="tk-title" required maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} aria-invalid={!!errs.title} />
          </Field>
          <Field label="Notes" htmlFor="tk-notes" error={errs.notes}>
            <Textarea id="tk-notes" maxLength={2000} className="min-h-20" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Priority" htmlFor="tk-priority" error={errs.priority}>
              <Select id="tk-priority" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>
                <option value="1">High</option>
                <option value="2">Medium</option>
                <option value="3">Low</option>
              </Select>
            </Field>
            <Field label="Estimate (min)" htmlFor="tk-est" error={errs.estimateMinutes}>
              <Input id="tk-est" type="number" min={1} max={1440} value={f.estimate} onChange={(e) => setF({ ...f, estimate: e.target.value })} />
            </Field>
            <Field label="Scheduled for" htmlFor="tk-sched" error={errs.scheduledDate}>
              <Input id="tk-sched" type="date" value={f.scheduled} onChange={(e) => setF({ ...f, scheduled: e.target.value })} />
            </Field>
            <Field label="Due date" htmlFor="tk-due" error={errs.dueDate}>
              <Input id="tk-due" type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} />
            </Field>
          </div>
          <Field label="Goal" htmlFor="tk-goal" error={errs.goalId}>
            <Select id="tk-goal" value={f.goalId} onChange={(e) => setF({ ...f, goalId: e.target.value })}>
              <option value="">No goal</option>
              {task?.goalId && !goals.data?.goals.some((g) => g.id === task.goalId) && <option value={task.goalId}>{task.goalTitle ?? "Current goal"}</option>}
              {(goals.data?.goals ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status" htmlFor="tk-status">
            <Select id="tk-status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as TaskStatus })}>
              {TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s === "TODO" ? "To do" : label(s)}
                </option>
              ))}
            </Select>
          </Field>
          {save.isError && Object.keys(errs).length === 0 && (
            <p role="alert" className="text-sm text-danger">
              {errorMessage(save.error)}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={save.isPending}>
              Save
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
