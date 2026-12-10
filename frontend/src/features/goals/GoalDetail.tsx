import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Flag,
  Link2,
  ListTodo,
  Lock,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Trash2,
  X,
} from "lucide-react";
import { ApiError, errorMessage, http } from "@/lib/api";
import type { GoalDetail as GoalDetailData, GoalList, GoalStatus, Milestone, Task } from "@/lib/types";
import { useAction } from "@/lib/hooks";
import { LEVEL_LABELS, PACE_LABELS, dateLabel, label, minutes, shortDate, timeAgo } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, Pill, ProgressBar, Segmented, Select, Skeleton } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Note, StatTile } from "@/components/layout/Shared";
import { cn } from "@/lib/utils";
import { GoalFormDialog, MOTIVATION_LABELS, childLevel, daysLeftText } from "./GoalForm";

type Detail = GoalDetailData;

const STATUS_TONE: Record<GoalStatus, string> = {
  ACTIVE: "bg-accent-soft text-accent-strong",
  PAUSED: "bg-surface-2 text-muted",
  COMPLETED: "bg-success-soft text-success",
  DROPPED: "bg-surface-2 text-muted",
  ARCHIVED: "bg-surface-2 text-muted",
};

/** Mutation that returns the updated goal: write it into the cache and refresh lists. */
function useGoalAction<V>(id: string, fn: (v: V) => Promise<Detail>, success?: string, after?: (d: Detail, v: V) => void) {
  const qc = useQueryClient();
  return useAction(fn, {
    invalidate: [["goals"], ["dashboard"]],
    success,
    onSuccess: (d, v) => {
      qc.setQueryData(["goal", id], d);
      after?.(d, v);
    },
  });
}

export default function GoalDetail() {
  const { id = "" } = useParams();
  const q = useQuery({ queryKey: ["goal", id], queryFn: () => http.get<Detail>(`/goals/${id}`), enabled: !!id });

  if (q.isPending) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-10 w-2/3" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Skeleton className="h-40 rounded-3xl" />
          <Skeleton className="h-40 rounded-3xl" />
          <Skeleton className="h-40 rounded-3xl" />
        </div>
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }
  if (q.isError || !q.data) {
    const notFound = q.error instanceof ApiError && q.error.status === 404;
    return (
      <div>
        <PageHeader title="Goal" />
        <Card>
          {notFound ? (
            <EmptyState
              icon={<Flag />}
              title="Goal not found"
              description="It may have been removed."
              action={
                <Button variant="outline" asChild>
                  <Link to="/goals">Back to goals</Link>
                </Button>
              }
            />
          ) : (
            <ErrorState message={errorMessage(q.error, "We couldn't load this goal.")} onRetry={() => q.refetch()} />
          )}
        </Card>
      </div>
    );
  }
  return <GoalView g={q.data} />;
}

function GoalView({ g }: { g: Detail }) {
  const [editing, setEditing] = useState(false);
  const [addingChild, setAddingChild] = useState(false);
  const navigate = useNavigate();
  const pace = PACE_LABELS[g.pace];
  const left = daysLeftText(g);
  const waitingOn = g.dependencies.filter((d) => d.status !== "COMPLETED");

  return (
    <div className="space-y-6">
      <div>
      <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link to="/goals" className="inline-flex items-center gap-1 hover:text-fg">
          <ArrowLeft className="size-4" /> Goals
        </Link>
        {g.parent && (
          <>
            <ChevronRight className="size-3.5" aria-hidden />
            <Link to={`/goals/${g.parent.id}`} className="max-w-[60vw] truncate hover:text-fg">
              {g.parent.title}
            </Link>
          </>
        )}
      </nav>

      <PageHeader
        eyebrow={LEVEL_LABELS[g.level]}
        title={g.title}
        description={g.description ?? undefined}
        actions={
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil /> Edit
          </Button>
        }
      />
      </div>

      <div className="-mt-3 flex flex-wrap items-center gap-2">
        <Pill className={STATUS_TONE[g.status]}>{label(g.status)}</Pill>
        {g.status === "ACTIVE" && pace && <Pill className={pace.tone}>{pace.text}</Pill>}
        <Pill className="bg-surface-2 text-muted">{label(g.category)}</Pill>
        <Pill className="bg-surface-2 text-muted">Priority {g.priority === 1 ? "high" : g.priority === 2 ? "medium" : "low"}</Pill>
        <Pill className="bg-surface-2 text-muted">Difficulty {g.difficulty}/5</Pill>
      </div>

      {g.status === "ACTIVE" && <SystemCard g={g} />}

      {g.blocked && (
        <Card className="flex items-start gap-3 border-warning/30 bg-warning-soft p-4">
          <Lock className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <div className="text-sm">
            <p className="font-semibold">Waiting on another goal</p>
            <p>
              This goal depends on{" "}
              {waitingOn.map((d, i) => (
                <span key={d.id}>
                  {i > 0 && ", "}
                  <Link to={`/goals/${d.id}`} className="font-medium underline">
                    {d.title}
                  </Link>
                </span>
              ))}
              . It's fine to prepare in the meantime.
            </p>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm text-muted">Progress</p>
          <p className="mt-1 font-display text-4xl font-semibold tabular">{g.progress}%</p>
          <ProgressBar className="mt-3" value={g.progress} label="Goal progress" />
          <ul className="mt-3 space-y-0.5 text-xs text-muted">
            {g.manualProgress != null && <li>Set manually to {g.manualProgress}%</li>}
            <li>
              Milestones {g.milestonesDone}/{g.milestonesTotal}
            </li>
            <li>
              Tasks {g.tasksDone}/{g.tasksTotal}
            </li>
            <li>Sub-goals {g.childCount}</li>
          </ul>
          <Note className="mt-3">Average of milestones, tasks and sub-goals; set a manual value to override.</Note>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted">Pace & deadline</p>
          <p className="mt-1 font-display text-2xl font-semibold">{g.status === "ACTIVE" ? pace?.text ?? "—" : label(g.status)}</p>
          <ul className="mt-3 space-y-1 text-sm">
            <li className="flex justify-between gap-2">
              <span className="text-muted">Start</span>
              <span>{dateLabel(g.startDate)}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-muted">Target</span>
              <span>{g.targetDate ? dateLabel(g.targetDate) : "No deadline"}</span>
            </li>
            {left && (
              <li className="flex justify-between gap-2">
                <span className="text-muted">Time</span>
                <span>{left}</span>
              </li>
            )}
            {g.estimatedHours != null && (
              <li className="flex justify-between gap-2">
                <span className="text-muted">Estimate</span>
                <span>{g.estimatedHours} h</span>
              </li>
            )}
          </ul>
          <Note className="mt-3">Pace compares progress with the share of time elapsed between start and target.</Note>
        </Card>
        <StatTile
          className="rounded-3xl p-5"
          label="Time in focus sessions"
          value={minutes(g.focusMinutes)}
          hint={
            <>
              From focus sessions linked to this goal or its tasks.{" "}
              {g.status === "ACTIVE" && (
                <Link to="/focus" className="font-medium text-accent-strong hover:underline">
                  Start one
                </Link>
              )}
            </>
          }
        />
      </div>

      <WoopCard g={g} onEdit={() => setEditing(true)} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <MilestonesCard g={g} />
        <TasksCard g={g} />
      </div>

      <details className="group space-y-4" open={(g.children ?? []).length > 0 || g.dependencies.length > 0 || undefined}>
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden /> Sub-goals, dependencies, check-in &amp; status
        </summary>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="pb-5">
          <CardHeader
            title="Sub-goals"
            description={g.level === "WEEKLY" ? "Weekly outcomes are the smallest level." : "Break this into smaller goals."}
            action={
              g.level !== "WEEKLY" ? (
                <Button size="sm" variant="outline" onClick={() => setAddingChild(true)}>
                  <Plus /> Add
                </Button>
              ) : undefined
            }
          />
          {(g.children ?? []).length === 0 ? (
            <p className="px-5 pt-4 text-sm text-muted">No sub-goals.</p>
          ) : (
            <ul className="space-y-2 px-5 pt-4">
              {(g.children ?? []).map((c) => (
                <li key={c.id}>
                  <Link to={`/goals/${c.id}`} className="block rounded-2xl border border-border p-3 hover:bg-surface-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-muted">{LEVEL_LABELS[c.level]}</span>
                      {c.status !== "ACTIVE" ? (
                        <Pill className={STATUS_TONE[c.status]}>{label(c.status)}</Pill>
                      ) : (
                        PACE_LABELS[c.pace] && <Pill className={PACE_LABELS[c.pace]!.tone}>{PACE_LABELS[c.pace]!.text}</Pill>
                      )}
                    </div>
                    <p className="mt-0.5 font-medium">{c.title}</p>
                    <div className="mt-2 flex items-center gap-3">
                      <ProgressBar value={c.progress} label={`${c.title} progress`} />
                      <span className="text-xs font-semibold tabular">{c.progress}%</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <DependenciesCard g={g} />
      </div>

      <div className="mt-4 space-y-4">
      <ReviewCard g={g} />
      <StatusCard g={g} onArchived={() => navigate("/goals")} />
      </div>
      </details>

      <GoalFormDialog open={editing} onOpenChange={setEditing} goal={g} />
      <GoalFormDialog
        open={addingChild}
        onOpenChange={setAddingChild}
        defaultParentId={g.id}
        defaultLevel={childLevel(g.level)}
        onSaved={(c) => navigate(`/goals/${c.id}`)}
      />
    </div>
  );
}

// ---------------------------------------------------------------- WOOP + motivation

function WoopStep({ letter, title, children, empty, onEdit }: { letter: string; title: string; children?: React.ReactNode; empty: string; onEdit: () => void }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft font-display text-sm font-semibold text-accent-strong" aria-hidden>
        {letter}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</p>
        {children ? (
          <div className="mt-0.5 space-y-1 whitespace-pre-line break-words text-sm">{children}</div>
        ) : (
          <button type="button" onClick={onEdit} className="mt-0.5 cursor-pointer text-left text-sm text-muted underline-offset-4 hover:text-fg hover:underline">
            {empty}
          </button>
        )}
      </div>
    </li>
  );
}

function WoopCard({ g, onEdit }: { g: Detail; onEdit: () => void }) {
  const outcome =
    g.successCriteria || g.why ? (
      <>
        {g.successCriteria && (
          <p>
            <span className="text-muted">Done when: </span>
            {g.successCriteria}
          </p>
        )}
        {g.why && (
          <p>
            <span className="text-muted">Why it matters: </span>
            {g.why}
          </p>
        )}
      </>
    ) : null;
  return (
    <Card className="pb-5">
      <CardHeader
        title="Wish, outcome, obstacle, plan"
        description="Seeing the goal clearly and planning for what blocks it - both matter."
        action={
          <Button size="sm" variant="ghost" onClick={onEdit}>
            <Pencil /> Edit
          </Button>
        }
      />
      <ol className="space-y-4 px-5 pt-4">
        <WoopStep letter="W" title="Wish" empty="" onEdit={onEdit}>
          {g.title}
        </WoopStep>
        <WoopStep letter="O" title="Outcome" empty="Add how you'll know it's done and why it matters" onEdit={onEdit}>
          {outcome}
        </WoopStep>
        <WoopStep letter="O" title="Obstacle" empty="Name what is most likely to get in the way" onEdit={onEdit}>
          {g.obstacle}
        </WoopStep>
        <WoopStep letter="P" title="Plan" empty="Add an if-then plan for that obstacle" onEdit={onEdit}>
          {g.ifThenPlan}
        </WoopStep>
      </ol>
      <div className="mx-5 mt-5 rounded-2xl bg-surface-2 p-4 text-sm">
        <p className="text-muted">Would you still pursue this if nobody knew?</p>
        {g.motivationType ? (
          <p className="mt-0.5 font-medium">{MOTIVATION_LABELS[g.motivationType]}</p>
        ) : (
          <button type="button" onClick={onEdit} className="mt-0.5 cursor-pointer text-left text-muted underline-offset-4 hover:text-fg hover:underline">
            Not answered yet - answer it
          </button>
        )}
        {g.motivationType === "EXTERNAL" && (
          <p className="mt-2 text-[13px] text-muted">
            Goals held mostly for other people are harder to keep going. Is there a part of this you care about yourself? You could reshape the goal around that
            part - or pause it and spend the energy on something that's yours.
          </p>
        )}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- milestones

function MilestonesCard({ g }: { g: Detail }) {
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDue, setEditDue] = useState("");
  const [del, setDel] = useState<Milestone | null>(null);

  const add = useGoalAction(g.id, () => http.post<Detail>(`/goals/${g.id}/milestones`, { title: title.trim(), dueDate: due || null }), "Milestone added", () => {
    setTitle("");
    setDue("");
  });
  const toggle = useGoalAction(g.id, (m: Milestone) => http.post<Detail>(`/goals/milestones/${m.id}/done`, { done: !m.doneAt }), undefined);
  const update = useGoalAction(
    g.id,
    (m: Milestone) => http.put<Detail>(`/goals/milestones/${m.id}`, { title: editTitle.trim(), dueDate: editDue || null }),
    "Milestone updated",
    () => setEditId(null),
  );
  const remove = useGoalAction(g.id, (m: Milestone) => http.del<Detail>(`/goals/milestones/${m.id}`), "Milestone removed", () => setDel(null));
  const addErr = add.error instanceof ApiError ? add.error.fields : {};

  return (
    <Card className="pb-5">
      <CardHeader title="Milestones" description={g.milestonesTotal > 0 ? `${g.milestonesDone} of ${g.milestonesTotal} reached` : "Checkpoints on the way"} />
      <div className="space-y-3 px-5 pt-4">
        {g.milestones.length === 0 ? (
          <p className="text-sm text-muted">No milestones yet. Two or three checkpoints make progress easier to see.</p>
        ) : (
          <ul className="space-y-1.5">
            {g.milestones.map((m) =>
              editId === m.id ? (
                <li key={m.id}>
                  <form
                    className="space-y-2 rounded-2xl border border-border p-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (editTitle.trim()) update.mutate(m);
                    }}
                  >
                    <Input aria-label="Milestone title" maxLength={160} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
                    <div className="flex flex-wrap items-center gap-2">
                      <Input aria-label="Due date" type="date" className="h-10 w-44" value={editDue} onChange={(e) => setEditDue(e.target.value)} />
                      <Button type="submit" size="sm" variant="accent" loading={update.isPending}>
                        Save
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setEditId(null)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                </li>
              ) : (
                <li key={m.id} className="flex items-center gap-2 rounded-2xl px-1 py-1.5">
                  <button
                    type="button"
                    className="cursor-pointer rounded-full text-muted hover:text-success disabled:opacity-50"
                    aria-label={m.doneAt ? `Mark ${m.title} as not reached` : `Mark ${m.title} reached`}
                    disabled={toggle.isPending && toggle.variables?.id === m.id}
                    onClick={() => toggle.mutate(m)}
                  >
                    {m.doneAt ? <CheckCircle2 className="size-5 text-success" /> : <Circle className="size-5" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm font-medium", m.doneAt && "text-muted line-through")}>{m.title}</p>
                    <p className="text-xs text-muted">
                      {m.doneAt ? `Reached ${shortDate(m.doneAt)}` : m.dueDate ? `Due ${dateLabel(m.dueDate)}` : "No due date"}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Edit ${m.title}`}
                    onClick={() => {
                      setEditId(m.id);
                      setEditTitle(m.title);
                      setEditDue(m.dueDate ?? "");
                    }}
                  >
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Delete ${m.title}`} onClick={() => setDel(m)}>
                    <Trash2 />
                  </Button>
                </li>
              ),
            )}
          </ul>
        )}
        <form
          className="flex flex-wrap gap-2 rounded-2xl bg-surface-2 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) add.mutate(undefined);
          }}
        >
          <Input aria-label="New milestone" placeholder="Add a milestone…" maxLength={160} className="h-10 min-w-0 flex-1 basis-48" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Input aria-label="Milestone due date" type="date" className="h-10 w-40" value={due} onChange={(e) => setDue(e.target.value)} />
          <Button type="submit" variant="accent" size="sm" className="h-10" loading={add.isPending} disabled={!title.trim()}>
            <Plus /> Add
          </Button>
          {Object.values(addErr).length > 0 && (
            <p role="alert" className="w-full text-[13px] text-danger">
              {Object.values(addErr).join(". ")}
            </p>
          )}
        </form>
      </div>
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title="Remove this milestone?"
        description={del ? `"${del.title}" will be removed from this goal.` : undefined}
        confirmLabel="Remove"
        loading={remove.isPending}
        onConfirm={() => del && remove.mutate(del)}
      />
    </Card>
  );
}

// ---------------------------------------------------------------- tasks

type GoalTask = Detail["tasks"][number];

function TasksCard({ g }: { g: Detail }) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("2");
  const invalidate = [["goal", g.id], ["goals"], ["tasks"], ["plan"], ["dashboard"]];
  const add = useAction(
    () =>
      http.post<Task>("/tasks", {
        title: title.trim(),
        notes: null,
        goalId: g.id,
        milestoneId: null,
        categoryId: null,
        priority: Number(priority),
        estimateMinutes: null,
        dueDate: null,
        scheduledDate: null,
      }),
    { invalidate, success: "Task added", onSuccess: () => setTitle("") },
  );
  const toggle = useAction((t: GoalTask) => http.post<Task>(`/tasks/${t.id}/status`, { status: t.status === "DONE" ? "TODO" : "DONE" }), {
    invalidate,
    success: (t) => (t.status === "DONE" ? "Task done - progress updated" : "Task reopened"),
  });

  return (
    <Card className="pb-5">
      <CardHeader
        title="Tasks"
        description={g.tasksTotal > 0 ? `${g.tasksDone} of ${g.tasksTotal} done` : "Concrete next actions"}
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link to="/planner">Planner</Link>
          </Button>
        }
      />
      <div className="space-y-3 px-5 pt-4">
        {g.tasks.length === 0 ? (
          <EmptyState className="py-4" icon={<ListTodo />} title="No tasks yet" description="What's the very next step? Add it below." />
        ) : (
          <ul className="space-y-1">
            {g.tasks.map((t) => {
              const isDone = t.status === "DONE";
              return (
                <li key={t.id} className="flex items-center gap-2 py-1.5">
                  <button
                    type="button"
                    className="cursor-pointer rounded-full text-muted hover:text-success disabled:opacity-50"
                    aria-label={isDone ? `Mark ${t.title} as not done` : `Mark ${t.title} done`}
                    disabled={toggle.isPending && toggle.variables?.id === t.id}
                    onClick={() => toggle.mutate(t)}
                  >
                    {isDone ? <CheckCircle2 className="size-5 text-success" /> : <Circle className="size-5" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm font-medium", isDone && "text-muted line-through")}>{t.title}</p>
                    <p className="text-xs text-muted">
                      {t.status === "IN_PROGRESS" ? "In progress" : t.status === "TODO" ? "To do" : label(t.status)}
                      {t.scheduledDate && ` · ${shortDate(t.scheduledDate)}`}
                      {t.dueDate && ` · due ${shortDate(t.dueDate)}`}
                      {t.estimateMinutes ? ` · ~${minutes(t.estimateMinutes)}` : ""}
                    </p>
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
        <form
          className="flex flex-wrap gap-2 rounded-2xl bg-surface-2 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) add.mutate();
          }}
        >
          <Input aria-label="New task for this goal" placeholder="Add a task…" maxLength={200} className="h-10 min-w-0 flex-1 basis-48" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Select aria-label="Priority" className="h-10 w-32 text-sm" value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="1">High</option>
            <option value="2">Medium</option>
            <option value="3">Low</option>
          </Select>
          <Button type="submit" variant="accent" size="sm" className="h-10" loading={add.isPending} disabled={!title.trim()}>
            <Plus /> Add
          </Button>
        </form>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- dependencies

function DependenciesCard({ g }: { g: Detail }) {
  const all = useQuery({ queryKey: ["goals"], queryFn: () => http.get<GoalList>("/goals") });
  const [pick, setPick] = useState("");
  const add = useGoalAction(g.id, () => http.post<Detail>(`/goals/${g.id}/dependencies`, { dependsOnId: pick }), "Dependency added", () => setPick(""));
  const remove = useGoalAction(g.id, (depId: string) => http.del<Detail>(`/goals/${g.id}/dependencies/${depId}`), "Dependency removed");
  const options = (all.data?.goals ?? []).filter((x) => x.id !== g.id && !g.dependsOn.includes(x.id) && x.status !== "DROPPED");
  const err = add.error instanceof ApiError ? Object.values(add.error.fields).join(". ") || add.error.message : null;

  return (
    <Card className="pb-5">
      <CardHeader title="Depends on" description="Goals that need to be completed first." />
      <div className="space-y-3 px-5 pt-4">
        {g.dependencies.length === 0 ? (
          <p className="text-sm text-muted">No dependencies.</p>
        ) : (
          <ul className="space-y-1.5">
            {g.dependencies.map((d) => (
              <li key={d.id} className="flex items-center gap-2 rounded-2xl border border-border p-2.5">
                {d.status === "COMPLETED" ? <Check className="size-4 text-success" aria-label="Completed" /> : <Lock className="size-4 text-warning" aria-label="Not completed yet" />}
                <Link to={`/goals/${d.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">
                  {d.title}
                </Link>
                <span className="text-xs text-muted tabular">{d.progress}%</span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove dependency on ${d.title}`}
                  disabled={remove.isPending && remove.variables === d.id}
                  onClick={() => remove.mutate(d.id)}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (pick) add.mutate(undefined);
          }}
        >
          <Select aria-label="Goal this depends on" className="h-10 min-w-0 flex-1 basis-48 text-sm" value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">{all.isPending ? "Loading goals…" : "Choose a goal…"}</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {LEVEL_LABELS[o.level]}: {o.title}
              </option>
            ))}
          </Select>
          <Button type="submit" size="sm" variant="outline" className="h-10" loading={add.isPending} disabled={!pick}>
            <Link2 /> Add
          </Button>
        </form>
        {err && (
          <p role="alert" className="text-[13px] text-danger">
            {err}
          </p>
        )}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- reviews

function ReviewCard({ g }: { g: Detail }) {
  const [relevant, setRelevant] = useState<"yes" | "no">("yes");
  const [note, setNote] = useState("");
  const [adjust, setAdjust] = useState("");
  const add = useGoalAction(
    g.id,
    () => http.post<Detail>(`/goals/${g.id}/reviews`, { stillRelevant: relevant === "yes", note: note.trim() || null, adjustTargetDate: adjust || null }),
    "Review saved",
    () => {
      setNote("");
      setAdjust("");
      setRelevant("yes");
    },
  );
  const errs = add.error instanceof ApiError ? add.error.fields : {};

  return (
    <Card className="pb-5">
      <CardHeader title="Check-in on this goal" description="A short review keeps goals honest. Changing course is a valid outcome." />
      <div className="grid gap-6 px-5 pt-4 lg:grid-cols-2">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate(undefined);
          }}
        >
          <div className="space-y-1.5">
            <span className="text-sm font-medium">Does this goal still matter to you?</span>
            <Segmented
              label="Still relevant"
              value={relevant}
              onChange={setRelevant}
              options={[
                { value: "yes", label: "Yes, still relevant" },
                { value: "no", label: "Not really" },
              ]}
            />
            {relevant === "no" && <p className="text-[13px] text-muted">That's useful to know. You can pause or drop it below - no guilt.</p>}
          </div>
          <Field label="Note (optional)" htmlFor="rv-note" error={errs.note}>
            <Textarea id="rv-note" maxLength={1000} className="min-h-20" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What's working, what's in the way?" />
          </Field>
          <Field label="Adjust target date (optional)" htmlFor="rv-date" error={errs.adjustTargetDate} hint={g.targetDate ? `Currently ${dateLabel(g.targetDate)}` : "No target date yet"}>
            <Input id="rv-date" type="date" value={adjust} onChange={(e) => setAdjust(e.target.value)} />
          </Field>
          <Button type="submit" variant="accent" loading={add.isPending}>
            Save review
          </Button>
        </form>
        <div>
          <h3 className="text-sm font-semibold">History</h3>
          {g.reviews.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No reviews yet.</p>
          ) : (
            <ol className="mt-2 space-y-2">
              {g.reviews.map((r) => (
                <li key={r.id} className="rounded-2xl border border-border p-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>{timeAgo(r.createdAt)}</span>
                    <span>· {r.progress}% at the time</span>
                    <Pill className={r.stillRelevant ? "bg-success-soft text-success" : "bg-surface-2 text-muted"}>
                      {r.stillRelevant ? "Still relevant" : "Questioned"}
                    </Pill>
                  </div>
                  {r.note && <p className="mt-1.5 text-sm">{r.note}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- status

function StatusCard({ g, onArchived }: { g: Detail; onArchived: () => void }) {
  const [confirm, setConfirm] = useState<"DROPPED" | "ARCHIVED" | null>(null);
  const set = useGoalAction(
    g.id,
    (status: GoalStatus) => (status === "ARCHIVED" ? http.del<Detail>(`/goals/${g.id}`) : http.post<Detail>(`/goals/${g.id}/status`, { status })),
    undefined,
    (_, status) => {
      setConfirm(null);
      if (status === "ARCHIVED") onArchived();
    },
  );
  const busy = (s: GoalStatus) => set.isPending && set.variables === s;

  return (
    <Card className="p-5">
      <h2 className="text-[15px] font-semibold">Status</h2>
      <p className="mt-0.5 text-sm text-muted">
        Currently <span className="font-medium text-fg">{label(g.status).toLowerCase()}</span>
        {g.completedAt && ` · completed ${shortDate(g.completedAt)}`}. Pausing is a normal part of having priorities.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {g.status !== "ACTIVE" && (
          <Button variant="outline" size="sm" loading={busy("ACTIVE")} onClick={() => set.mutate("ACTIVE")}>
            <Play /> {g.status === "PAUSED" ? "Resume" : "Make active again"}
          </Button>
        )}
        {g.status === "ACTIVE" && (
          <Button variant="outline" size="sm" loading={busy("PAUSED")} onClick={() => set.mutate("PAUSED")}>
            <Pause /> Pause
          </Button>
        )}
        {g.status !== "COMPLETED" && (
          <Button variant="accent" size="sm" loading={busy("COMPLETED")} onClick={() => set.mutate("COMPLETED")}>
            <CheckCircle2 /> Mark completed
          </Button>
        )}
        {g.status !== "DROPPED" && (
          <Button variant="ghost" size="sm" onClick={() => setConfirm("DROPPED")}>
            <X /> Let it go
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={() => setConfirm("ARCHIVED")}>
          <Archive /> Archive
        </Button>
      </div>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === "ARCHIVED" ? "Archive this goal?" : "Let this goal go?"}
        description={
          confirm === "ARCHIVED"
            ? "It disappears from your lists but its history is kept."
            : "Dropping a goal that no longer fits frees attention for the ones that do. You can make it active again later."
        }
        confirmLabel={confirm === "ARCHIVED" ? "Archive" : "Drop goal"}
        destructive={confirm === "ARCHIVED"}
        loading={set.isPending}
        onConfirm={() => confirm && set.mutate(confirm)}
      />
    </Card>
  );
}

/**
 * Goals give direction; systems make progress (Atomic Habits ch. 1). This card answers "what do I do for this goal
 * next?" - one open task to start, plus the habits and learning paths that move it every day.
 */
function SystemCard({ g }: { g: Detail }) {
  const next = g.tasks.find((t) => t.status !== "DONE" && t.status !== "CANCELLED" && t.status !== "SKIPPED");
  const systems = g.habits.length + g.learningPaths.length;
  return (
    <Card className="p-5 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-strong">What moves this goal</p>
      {next ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted">Next action</p>
            <p className="font-display text-xl leading-snug">{next.title}</p>
          </div>
          <Button variant="accent" asChild>
            <Link to={`/focus?task=${next.id}`}>
              <Play /> Focus on it
            </Link>
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-sm">
          <span className="font-semibold">No next action yet.</span> <span className="text-muted">Add one small, concrete task in the Tasks card below.</span>
        </p>
      )}
      <div className="mt-4 border-t border-border pt-4">
        <p className="text-xs text-muted">Daily systems {systems === 0 && "- none linked yet"}</p>
        {systems === 0 ? (
          <p className="mt-1 text-sm text-muted">
            A goal moves fastest with something you do regularly.{" "}
            <Link to="/habits/new" className="font-medium text-accent-strong hover:underline">
              Add a habit
            </Link>{" "}
            and link it to this goal in its details.
          </p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {g.habits.map((h) => (
              <li key={h.id}>
                <Link to={`/habits/${h.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm hover:bg-surface-2">
                  <Repeat className="size-3.5 text-accent-strong" aria-hidden /> {h.title}
                </Link>
              </li>
            ))}
            {g.learningPaths.map((p) => (
              <li key={p.id}>
                <Link to={`/academy/paths/${p.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm hover:bg-surface-2">
                  <BookOpen className="size-3.5 text-accent-strong" aria-hidden /> {p.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}