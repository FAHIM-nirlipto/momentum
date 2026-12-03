import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronLeft, ChevronRight, Clock, NotebookPen, Pencil, Play, Plus, Square, Tag, Trash2 } from "lucide-react";
import { ApiError, errorMessage, http } from "@/lib/api";
import { useAction, useNow } from "@/lib/hooks";
import { KIND_LABELS, addDays, clock, dateLabel, hms, isoDate, minutes, mondayOf, shortDate } from "@/lib/format";
import type { ActivityCategory, DayReport, Task, TimeEntry, WeekReport } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, Pill, Segmented, Select, Skeleton } from "@/components/ui/misc";
import { ConfirmDialog, Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note, StatTile, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";

type Rating = "MEANINGFUL" | "NEUTRAL" | "UNNECESSARY";
const RATINGS: { value: Rating; label: string; tone: string }[] = [
  { value: "MEANINGFUL", label: "Meaningful", tone: "border-success bg-success-soft text-success" },
  { value: "NEUTRAL", label: "Neutral", tone: "border-info bg-info-soft text-info" },
  { value: "UNNECESSARY", label: "Unnecessary", tone: "border-warning bg-warning-soft text-warning" },
];
const KIND_ORDER = Object.keys(KIND_LABELS);
const INVALIDATE = [["time"], ["dashboard"]];

function fieldsOf(e: unknown): Record<string, string> {
  return e instanceof ApiError ? e.fields : {};
}

/** ISO instant -> "YYYY-MM-DDTHH:mm" in the browser's local time (for datetime-local inputs). */
function toLocalInput(iso: string | Date) {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return `${isoDate(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function fromLocalInput(v: string) {
  return new Date(v).toISOString();
}

export default function TimeTracking() {
  const [view, setView] = useState<"DAY" | "WEEK">("DAY");
  const [date, setDate] = useState(() => isoDate());
  const today = isoDate();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Time"
        title="Where your time goes"
        description="Track honestly, rate what mattered, and adjust gently. Rest and family time are part of a good day."
        actions={
          <Button asChild variant="outline">
            <Link to={view === "DAY" ? `/time/audit/${date}` : `/time/audit/${mondayOf(date)}?period=WEEK`}>
              <NotebookPen /> Time audit
            </Link>
          </Button>
        }
      />

      <TimerCard />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: "DAY", label: "Day" },
            { value: "WEEK", label: "Week" },
          ]}
        />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label={view === "DAY" ? "Previous day" : "Previous week"} onClick={() => setDate(addDays(date, view === "DAY" ? -1 : -7))}>
            <ChevronLeft />
          </Button>
          <span className="min-w-36 text-center text-sm font-medium">
            {view === "DAY" ? dateLabel(date) : `Week of ${shortDate(mondayOf(date))}`}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label={view === "DAY" ? "Next day" : "Next week"}
            disabled={view === "DAY" ? date >= today : mondayOf(date) >= mondayOf(today)}
            onClick={() => setDate(addDays(date, view === "DAY" ? 1 : 7))}
          >
            <ChevronRight />
          </Button>
          {date !== today && (
            <Button variant="ghost" size="sm" onClick={() => setDate(today)}>
              Today
            </Button>
          )}
        </div>
      </div>

      {view === "DAY" ? <DayView date={date} /> : <WeekView date={date} onPickDay={(d) => { setDate(d); setView("DAY"); }} />}
    </div>
  );
}

// ------------------------------------------------------------------ shared data hooks

function useCategories() {
  return useQuery({ queryKey: ["time", "categories"], queryFn: () => http.get<ActivityCategory[]>("/time/categories"), staleTime: 5 * 60_000 });
}
function useOpenTasks() {
  return useQuery({ queryKey: ["tasks", "OPEN"], queryFn: () => http.get<Task[]>("/tasks", { view: "OPEN" }) });
}

function CategoryDot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-full", className)} style={{ background: color }} />;
}

// ------------------------------------------------------------------ running timer

function TimerCard() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["time", "timer"], queryFn: () => http.get<TimeEntry | null>("/time/timer"), refetchInterval: 60_000 });
  const cats = useCategories();
  const tasks = useOpenTasks();
  const now = useNow(1000);
  const [categoryId, setCategoryId] = useState("");
  const [taskId, setTaskId] = useState("");
  const [description, setDescription] = useState("");
  const [catOpen, setCatOpen] = useState(false);
  const [earlier, setEarlier] = useState(false);
  const [endTime, setEndTime] = useState("");
  const [endErr, setEndErr] = useState<string | undefined>();

  const { refetch } = q;
  useEffect(() => {
    const f = () => {
      if (document.visibilityState === "visible") void refetch();
    };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [refetch]);

  const start = useAction<void, TimeEntry>(
    () => http.post<TimeEntry>("/time/timer/start", { categoryId, taskId: taskId || null, description: description.trim() || null }),
    {
      invalidate: INVALIDATE,
      success: "Timer started",
      onSuccess: () => {
        setDescription("");
      },
    },
  );
  const stop = useAction<string | null, TimeEntry | null>(
    (endAt) => http.post<TimeEntry | null>("/time/timer/stop", endAt ? { endAt } : {}),
    {
      invalidate: INVALIDATE,
      success: (d) => (d ? "Saved to your day" : "Under a minute - nothing saved"),
      onSuccess: () => {
        setEarlier(false);
        setEndTime("");
        qc.setQueryData(["time", "timer"], null);
      },
    },
  );

  const run = q.data;
  const elapsed = run
    ? (new Date(run.serverNow ?? run.startedAt).getTime() - new Date(run.startedAt).getTime()) / 1000 + Math.max(0, (now - q.dataUpdatedAt) / 1000)
    : 0;

  const stopEarlier = () => {
    if (!run) return;
    if (!endTime) {
      setEndErr("Pick the time you stopped");
      return;
    }
    const start = new Date(run.startedAt);
    const [h, m] = endTime.split(":").map(Number);
    const end = new Date(start);
    end.setHours(h ?? 0, m ?? 0, 0, 0);
    if (end.getTime() <= start.getTime()) end.setDate(end.getDate() + 1);
    if (end.getTime() > Date.now()) {
      setEndErr("That time hasn't happened yet");
      return;
    }
    setEndErr(undefined);
    stop.mutate(end.toISOString());
  };

  if (q.isPending) return <Skeleton className="h-36" />;
  if (q.isError) return <Card><ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /></Card>;

  if (run) {
    return (
      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-strong">
            <Clock className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <CategoryDot color={run.categoryColor} /> {run.categoryLabel}
            </p>
            <p className="truncate text-sm text-muted">
              {run.description || run.taskTitle || "Running"} · since {clock(run.startedAt)}
            </p>
          </div>
          <span className="font-display text-3xl tabular">{hms(elapsed)}</span>
          <Button variant="accent" onClick={() => stop.mutate(null)} loading={stop.isPending && !earlier}>
            <Square /> Stop
          </Button>
        </div>
        {elapsed > 3 * 3600 && !earlier && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-spark-soft px-4 py-3 text-sm">
            <span className="flex-1">Still going? It's been over 3 hours. If you stopped a while ago, you can set the real end time.</span>
            <Button size="sm" variant="outline" onClick={() => setEarlier(true)}>
              I stopped earlier
            </Button>
          </div>
        )}
        <div className="mt-3">
          {!earlier ? (
            <button type="button" className="cursor-pointer text-sm text-muted underline-offset-4 hover:underline" onClick={() => setEarlier(true)}>
              I stopped earlier…
            </button>
          ) : (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="I stopped at" htmlFor="stop-at" error={endErr} className="w-40">
                <Input id="stop-at" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
              </Field>
              <Button onClick={stopEarlier} loading={stop.isPending}>
                Stop at this time
              </Button>
              <Button variant="ghost" onClick={() => setEarlier(false)}>
                Cancel
              </Button>
            </div>
          )}
        </div>
      </Card>
    );
  }

  const catList = cats.data ?? [];
  return (
    <Card className="p-5">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!categoryId) {
            toast.error("Pick a category first");
            return;
          }
          start.mutate();
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold">Start a timer</h2>
          <Button type="button" variant="ghost" size="sm" onClick={() => setCatOpen(true)}>
            <Tag /> New category
          </Button>
        </div>
        {cats.isPending ? (
          <Skeleton className="h-20" />
        ) : cats.isError ? (
          <ErrorState onRetry={() => void cats.refetch()} />
        ) : (
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Category">
            {catList.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={categoryId === c.id}
                onClick={() => setCategoryId(c.id)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                  categoryId === c.id ? "border-accent bg-accent-soft text-accent-strong" : "border-border bg-surface hover:bg-surface-2",
                )}
              >
                <CategoryDot color={c.color} /> {c.label}
              </button>
            ))}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="What are you doing? (optional)" htmlFor="timer-desc">
            <Input id="timer-desc" value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="Task (optional)" htmlFor="timer-task">
            <Select id="timer-task" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              <option value="">No task</option>
              {(tasks.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Button type="submit" variant="accent" loading={start.isPending} disabled={!categoryId}>
          <Play /> Start
        </Button>
      </form>
      <CategoryDialog
        open={catOpen}
        onOpenChange={setCatOpen}
        onCreated={(list, label) => {
          const c = list.find((x) => x.label === label);
          if (c) setCategoryId(c.id);
        }}
      />
    </Card>
  );
}

function CategoryDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (list: ActivityCategory[], label: string) => void;
}) {
  const qc = useQueryClient();
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState("OTHER");
  const [color, setColor] = useState("#5b7fd1");
  const [errs, setErrs] = useState<Record<string, string>>({});
  useEffect(() => {
    if (open) {
      setLabel("");
      setKind("OTHER");
      setErrs({});
    }
  }, [open]);
  const save = useMutation({
    mutationFn: () => http.post<ActivityCategory[]>("/time/categories", { label: label.trim(), kind, color }),
    onSuccess: (list) => {
      qc.setQueryData(["time", "categories"], list);
      toast.success("Category added");
      onCreated(list, label.trim());
      onOpenChange(false);
    },
    onError: (e) => {
      const fe = fieldsOf(e);
      setErrs(fe);
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>New category</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4 px-5 pb-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!label.trim()) {
              setErrs({ label: "Give it a name" });
              return;
            }
            save.mutate();
          }}
        >
          <Field label="Name" htmlFor="cat-label" error={errs.label}>
            <Input id="cat-label" value={label} maxLength={40} aria-invalid={!!errs.label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <Field label="Counts as" htmlFor="cat-kind" error={errs.kind} hint="Used to group the day and week reports.">
            <Select id="cat-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
              {KIND_ORDER.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Colour" htmlFor="cat-color" error={errs.color}>
            <input id="cat-color" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-11 w-20 cursor-pointer rounded-xl border border-border bg-surface p-1" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={save.isPending}>
              Add
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ day view

function DayView({ date }: { date: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["time", "day", date], queryFn: () => http.get<DayReport>(`/time/report/day/${date}`) });
  const [editing, setEditing] = useState<TimeEntry | "new" | null>(null);
  const [deleting, setDeleting] = useState<TimeEntry | null>(null);

  const rate = useAction<{ id: string; valueRating: Rating | null }, TimeEntry>(
    ({ id, valueRating }) => http.post<TimeEntry>(`/time/entries/${id}/rating`, { valueRating }),
    {
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: ["time", "day"] });
        void qc.invalidateQueries({ queryKey: ["time", "week"] });
      },
    },
  );
  const del = useAction<string, void>((id) => http.del<void>(`/time/entries/${id}`), {
    invalidate: INVALIDATE,
    success: "Entry deleted",
    onSuccess: () => setDeleting(null),
  });

  const r = q.data;
  const pie = useMemo(() => (r ? r.byCategory.filter((c) => c.minutes > 0) : []), [r]);

  if (q.isPending)
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  if (!r) return null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Tracked" value={minutes(r.trackedMinutes)} hint={`of ${minutes(r.dayMinutes)} so far`} />
        <StatTile label="Not tracked" value={minutes(r.untrackedMinutes)} hint="just not logged" />
        <StatTile label="Focus sessions" value={minutes(r.focusMinutes)} hint="time in sessions" />
        <StatTile label="Interruptions" value={minutes(r.interruptionMinutes)} hint="minutes lost, your estimate" />
        <StatTile label="Sleep" value={minutes(r.sleepMinutes)} />
        <StatTile label="Learning" value={minutes(r.learningMinutes)} />
        <StatTile label="Entertainment" value={minutes(r.entertainmentMinutes)} />
        <StatTile
          label="Your ratings"
          value={minutes(r.byValue.MEANINGFUL ?? 0)}
          hint={`meaningful · ${minutes(r.byValue.NEUTRAL ?? 0)} neutral · ${minutes(r.byValue.UNNECESSARY ?? 0)} unnecessary`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card className="pb-5">
          <CardHeader title="By category" />
          {pie.length === 0 ? (
            <p className="px-5 pt-3 text-sm text-muted">Nothing tracked yet for this day.</p>
          ) : (
            <>
              <div className="mx-auto mt-2 h-48 w-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pie} dataKey="minutes" nameKey="label" innerRadius={52} outerRadius={84} paddingAngle={1.5} stroke="none">
                      {pie.map((c) => (
                        <Cell key={c.categoryId} fill={c.color} />
                      ))}
                    </Pie>
                    <Tooltip {...chartTooltip} formatter={(v, n) => [minutes(Number(v)), String(n)]} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-3 space-y-1.5 px-5 text-sm">
                {pie.map((c) => (
                  <li key={c.categoryId} className="flex items-center gap-2">
                    <CategoryDot color={c.color} />
                    <span className="flex-1">{c.label}</span>
                    <span className="text-muted tabular">{minutes(c.minutes)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        <Card className="pb-2">
          <CardHeader
            title="Entries"
            action={
              <Button size="sm" variant="outline" onClick={() => setEditing("new")}>
                <Plus /> Add past activity
              </Button>
            }
          />
          {r.entries.length === 0 ? (
            <EmptyState
              icon={<Clock />}
              title="No entries for this day"
              description="Start a timer above or add something you already did."
              action={
                <Button variant="accent" onClick={() => setEditing("new")}>
                  Add past activity
                </Button>
              }
            />
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {r.entries.map((e) => (
                <li key={e.id} className="px-5 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryDot color={e.categoryColor} />
                    <span className="text-sm font-medium">{e.categoryLabel}</span>
                    <span className="text-xs text-muted tabular">
                      {clock(e.startedAt)}–{e.endedAt ? clock(e.endedAt) : "now"}
                    </span>
                    {e.source !== "MANUAL" && <Pill className="bg-surface-2 text-muted">{e.source === "FOCUS" ? "Focus session" : "Timer"}</Pill>}
                    <span className="ml-auto flex items-center">
                      {e.endedAt ? (
                        <Button variant="ghost" size="icon-sm" aria-label="Edit entry" onClick={() => setEditing(e)}>
                          <Pencil />
                        </Button>
                      ) : (
                        <Pill className="bg-accent-soft text-accent-strong">Running</Pill>
                      )}
                      <Button variant="ghost" size="icon-sm" aria-label="Delete entry" onClick={() => setDeleting(e)}>
                        <Trash2 />
                      </Button>
                    </span>
                  </div>
                  {(e.description || e.taskTitle) && (
                    <p className="mt-0.5 text-[13px] text-muted">
                      {e.description}
                      {e.description && e.taskTitle ? " · " : ""}
                      {e.taskTitle}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="How did this time feel?">
                    {RATINGS.map((x) => (
                      <button
                        key={x.value}
                        type="button"
                        aria-pressed={e.valueRating === x.value}
                        disabled={rate.isPending}
                        onClick={() => rate.mutate({ id: e.id, valueRating: e.valueRating === x.value ? null : x.value })}
                        className={cn(
                          "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                          e.valueRating === x.value ? x.tone : "border-border text-muted hover:bg-surface-2",
                        )}
                      >
                        {x.label}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Note>
        “Not tracked” is simply time without an entry - it isn't judged. Ratings are your own view of each block; rest, family and entertainment
        count as life, not waste. Focus-session time appears here automatically.
      </Note>

      <EntryDialog date={date} editing={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this entry?"
        description={deleting ? `${deleting.categoryLabel}, ${clock(deleting.startedAt)}–${deleting.endedAt ? clock(deleting.endedAt) : "now"}` : undefined}
        confirmLabel="Delete"
        loading={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </div>
  );
}

function EntryDialog({ date, editing, onClose }: { date: string; editing: TimeEntry | "new" | null; onClose: () => void }) {
  const qc = useQueryClient();
  const cats = useCategories();
  const tasks = useOpenTasks();
  const [categoryId, setCategoryId] = useState("");
  const [taskId, setTaskId] = useState("");
  const [description, setDescription] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [rating, setRating] = useState<Rating | "">("");
  const [errs, setErrs] = useState<Record<string, string>>({});

  useEffect(() => {
    setErrs({});
    if (editing === "new") {
      const isToday = date === isoDate();
      const endD = isToday ? new Date() : new Date(`${date}T10:00:00`);
      const startD = new Date(endD.getTime() - 60 * 60_000);
      setCategoryId("");
      setTaskId("");
      setDescription("");
      setStart(toLocalInput(startD));
      setEnd(toLocalInput(endD));
      setRating("");
    } else if (editing) {
      setCategoryId(editing.categoryId);
      setTaskId(editing.taskId ?? "");
      setDescription(editing.description ?? "");
      setStart(toLocalInput(editing.startedAt));
      setEnd(editing.endedAt ? toLocalInput(editing.endedAt) : toLocalInput(new Date()));
      setRating(editing.valueRating ?? "");
    }
  }, [editing, date]);

  const save = useMutation({
    mutationFn: () => {
      const body = {
        categoryId,
        taskId: taskId || null,
        description: description.trim() || null,
        startedAt: fromLocalInput(start),
        endedAt: fromLocalInput(end),
        valueRating: rating || null,
      };
      return editing && editing !== "new" ? http.put<TimeEntry>(`/time/entries/${editing.id}`, body) : http.post<TimeEntry>("/time/entries", body);
    },
    onSuccess: () => {
      INVALIDATE.forEach((k) => void qc.invalidateQueries({ queryKey: k }));
      toast.success("Saved");
      onClose();
    },
    onError: (e) => {
      const fe = fieldsOf(e);
      setErrs(fe);
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!categoryId) local.categoryId = "Pick a category";
    if (!start) local.startedAt = "Choose a start";
    if (!end) local.endedAt = "Choose an end";
    else if (start && new Date(end) <= new Date(start)) local.endedAt = "must be after the start";
    setErrs(local);
    if (!Object.keys(local).length) save.mutate();
  };

  const taskList = tasks.data ?? [];
  const taskMissing = !!taskId && !taskList.some((t) => t.id === taskId);

  return (
    <Dialog open={!!editing} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{editing === "new" ? "Add past activity" : "Edit entry"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4 overflow-y-auto px-5 pb-5" noValidate>
          <Field label="Category" htmlFor="entry-cat" error={errs.categoryId}>
            <Select id="entry-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-invalid={!!errs.categoryId}>
              <option value="">Choose…</option>
              {(cats.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} ({KIND_LABELS[c.kind] ?? c.kind})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Description (optional)" htmlFor="entry-desc" error={errs.description}>
            <Input id="entry-desc" value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="Task (optional)" htmlFor="entry-task" error={errs.taskId}>
            <Select id="entry-task" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              <option value="">No task</option>
              {taskMissing && editing && editing !== "new" && <option value={taskId}>{editing.taskTitle ?? "Current task"}</option>}
              {taskList.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Start" htmlFor="entry-start" error={errs.startedAt}>
              <Input id="entry-start" type="datetime-local" value={start} aria-invalid={!!errs.startedAt} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label="End" htmlFor="entry-end" error={errs.endedAt}>
              <Input id="entry-end" type="datetime-local" value={end} aria-invalid={!!errs.endedAt} onChange={(e) => setEnd(e.target.value)} />
            </Field>
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">How did this time feel? (optional)</p>
            <div className="flex flex-wrap gap-1.5">
              {RATINGS.map((x) => (
                <button
                  key={x.value}
                  type="button"
                  aria-pressed={rating === x.value}
                  onClick={() => setRating(rating === x.value ? "" : x.value)}
                  className={cn(
                    "cursor-pointer rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                    rating === x.value ? x.tone : "border-border text-muted hover:bg-surface-2",
                  )}
                >
                  {x.label}
                </button>
              ))}
            </div>
          </div>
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

// ------------------------------------------------------------------ week view

function WeekView({ date, onPickDay }: { date: string; onPickDay: (d: string) => void }) {
  const monday = mondayOf(date);
  const q = useQuery({ queryKey: ["time", "week", monday], queryFn: () => http.get<WeekReport>(`/time/report/week/${monday}`) });

  const r = q.data;
  const kinds = useMemo(() => {
    if (!r) return [];
    const present = new Set<string>();
    r.days.forEach((d) => Object.entries(d.byKind).forEach(([k, v]) => v > 0 && present.add(k)));
    return [...KIND_ORDER.filter((k) => present.has(k)), ...[...present].filter((k) => !KIND_ORDER.includes(k))];
  }, [r]);
  const rows = useMemo(
    () =>
      (r?.days ?? []).map((d) => {
        const row: Record<string, number | string> = { date: d.date, label: dateLabel(d.date).split(" ")[0] ?? d.date };
        kinds.forEach((k) => (row[k] = d.byKind[k] ?? 0));
        return row;
      }),
    [r, kinds],
  );

  if (q.isPending) return <Skeleton className="h-80" />;
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  if (!r) return null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Tracked this week" value={minutes(r.trackedMinutes)} />
        <StatTile label="Focus sessions" value={minutes(r.focusMinutes)} hint="time in sessions" />
        <StatTile label="Learning" value={minutes(r.byKind.LEARNING ?? 0)} />
        <StatTile label="Rest & family" value={minutes((r.byKind.REST ?? 0) + (r.byKind.RELATIONSHIPS ?? 0))} />
      </div>

      <Card className="pb-4">
        <CardHeader title="Each day by kind" description="Tap a day to open it" />
        {kinds.length === 0 ? (
          <EmptyState icon={<Clock />} title="Nothing tracked this week" description="Entries from timers, focus sessions and past activities appear here." />
        ) : (
          <>
            <div className="mt-4 h-64 px-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={rows}
                  margin={{ top: 4, right: 8, left: -14, bottom: 0 }}
                  onClick={(e) => {
                    const p = (e as { activePayload?: { payload?: { date?: string } }[] } | null)?.activePayload?.[0]?.payload?.date;
                    if (p) onPickDay(p);
                  }}
                >
                  <XAxis dataKey="label" {...chartAxis} />
                  <YAxis {...chartAxis} tickFormatter={(v: number) => `${Math.round(v / 60)}h`} />
                  <Tooltip {...chartTooltip} formatter={(v, n) => [minutes(Number(v)), KIND_LABELS[String(n)] ?? String(n)]} />
                  {kinds.map((k, i) => (
                    <Bar key={k} dataKey={k} stackId="a" fill={chart(i)} maxBarSize={36} className="cursor-pointer" />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 px-5 text-xs text-muted">
              {kinds.map((k, i) => (
                <li key={k} className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full" style={{ background: chart(i) }} /> {KIND_LABELS[k] ?? k} · {minutes(r.byKind[k] ?? 0)}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      <div className="flex flex-wrap gap-2">
        {r.days.map((d) => (
          <Button key={d.date} variant="outline" size="sm" onClick={() => onPickDay(d.date)}>
            {shortDate(d.date)} · {minutes(d.trackedMinutes)}
          </Button>
        ))}
      </div>
      <Note>Colours repeat after six kinds - check the legend. Nothing here is labelled good or bad; your own ratings live on each entry.</Note>
      <Button asChild variant="link" className="px-0">
        <Link to={`/time/audit/${monday}?period=WEEK`}>Reflect on this week →</Link>
      </Button>
    </div>
  );
}
