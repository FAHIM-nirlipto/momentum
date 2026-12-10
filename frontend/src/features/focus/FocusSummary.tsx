import { Link, useLocation, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CornerDownRight, Flag, ListChecks, Play, Timer } from "lucide-react";
import { errorMessage, http } from "@/lib/api";
import { clock, dateLabel, duration } from "@/lib/format";
import type { FocusSession } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, Pill, Skeleton } from "@/components/ui/misc";
import { Note, StatTile } from "@/components/layout/Shared";
import { BreakTimer } from "./BreakTimer";

const OUTCOME: Record<string, { text: string; tone: string }> = {
  YES: { text: "Outcome reached", tone: "bg-success-soft text-success" },
  PARTLY: { text: "Partly reached", tone: "bg-accent-soft text-accent-strong" },
  NO: { text: "Not this time", tone: "bg-surface-2 text-muted" },
};

export default function FocusSummary() {
  const { id = "" } = useParams();
  const location = useLocation();
  const justFinished = (location.state as { justFinished?: boolean } | null)?.justFinished === true;
  const q = useQuery({ queryKey: ["focus", "session", id], queryFn: () => http.get<FocusSession>(`/focus/sessions/${id}`), enabled: !!id });

  if (q.isPending) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-2/3" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-48" />
      </div>
    );
  }
  if (q.isError) return <ErrorState message={errorMessage(q.error, "We couldn't load this session.")} onRetry={() => void q.refetch()} />;
  const s = q.data;
  if (!s) return <EmptyState icon={<Timer />} title="Session not found" action={<Button asChild variant="accent"><Link to="/focus">Start a session</Link></Button>} />;

  const live = s.status === "RUNNING" || s.status === "PAUSED";
  const distractions = s.distractions ?? [];
  const lostTotal = distractions.reduce((a, d) => a + (d.minutesLost ?? 0), 0);
  const actualSeconds = live ? (s.elapsedSeconds ?? 0) : (s.focusedSeconds ?? 0);
  const wallSeconds = s.endedAt ? Math.max(0, (new Date(s.endedAt).getTime() - new Date(s.startedAt).getTime()) / 1000) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={dateLabel(s.localDate)}
        title={s.intention}
        description={
          <>
            {clock(s.startedAt)}
            {s.endedAt ? ` – ${clock(s.endedAt)}` : ""} · {s.mode === "OPEN" ? "Continuous session" : "Timed session"}
          </>
        }
        actions={
          <>
            {s.outcome && <Pill className={OUTCOME[s.outcome]?.tone}>{OUTCOME[s.outcome]?.text}</Pill>}
            {s.status === "ABANDONED" && <Pill className="bg-surface-2 text-muted">Ended early</Pill>}
            <Pill className={s.depth === "SHALLOW" ? "bg-surface-2 text-muted" : "bg-info-soft text-info"}>
              {s.depth === "SHALLOW" ? "Shallow work" : "Deep work"}
            </Pill>
            {s.ritualDone && <Pill className="bg-success-soft text-success">Start ritual done</Pill>}
            {live && <Pill className="bg-accent-soft text-accent-strong">{s.status === "PAUSED" ? "Paused" : "In progress"}</Pill>}
          </>
        }
      />

      {justFinished && s.status === "COMPLETED" && s.breakSeconds > 0 && <BreakTimer breakSeconds={s.breakSeconds} />}

      {live && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm">This session is still running.</p>
          <Button asChild variant="accent" size="sm">
            <Link to="/focus">Return to focus</Link>
          </Button>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Time in session" value={duration(actualSeconds)} hint={s.mode === "TIMER" && s.plannedSeconds ? `planned ${duration(s.plannedSeconds)}` : "no countdown"} />
        <StatTile label="Pauses" value={s.pauseCount} hint={s.pausedSeconds > 0 ? `${duration(s.pausedSeconds)} paused` : "none"} />
        <StatTile label="Interruptions" value={distractions.length} hint={lostTotal > 0 ? `${lostTotal} min lost (your estimate)` : "no minutes lost"} />
        <StatTile label="Quality · energy" value={`${s.quality ?? "–"} · ${s.energy ?? "–"}`} hint="your own ratings, out of 5" />
      </div>
      <Note>
        Time in session counts the minutes inside the session (pauses excluded)
        {wallSeconds != null ? `; start to end took ${duration(wallSeconds)} on the clock` : ""}. It measures time, not attention - your
        rating tells that part.
      </Note>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="pb-5">
          <CardHeader title="Interruptions" description={distractions.length ? `${lostTotal} min lost in total` : undefined} />
          {distractions.length === 0 ? (
            <p className="px-5 pt-3 text-sm text-muted">None recorded in this session.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border px-5">
              {distractions.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                  <span className="font-medium">{d.label}</span>
                  <Pill className="bg-surface-2 text-muted">{d.triggerSource === "INTERNAL" ? "Internal" : "External"}</Pill>
                  {d.actedOn && <Pill className="bg-warning-soft text-warning">Acted on</Pill>}
                  <span className="ml-auto text-muted tabular">
                    {d.minutesLost} min · {clock(d.occurredAt)}
                  </span>
                  {d.note && <p className="w-full text-[13px] text-muted">{d.note}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="pb-5">
          <CardHeader title="Reflection" />
          <div className="space-y-3 px-5 pt-3 text-sm">
            <p>
              <span className="text-muted">Outcome: </span>
              {s.outcome ? OUTCOME[s.outcome]?.text : s.status === "ABANDONED" ? "Session ended early" : "Not rated"}
            </p>
            <p>
              <span className="text-muted">Planned vs actual: </span>
              {s.mode === "TIMER" && s.plannedSeconds ? `${duration(s.plannedSeconds)} planned · ${duration(actualSeconds)} in session` : `${duration(actualSeconds)} (continuous)`}
            </p>
            {s.reviewNote ? <p className="whitespace-pre-wrap rounded-2xl bg-surface-2 p-3">{s.reviewNote}</p> : <p className="text-muted">No note.</p>}
            {s.parkNote && (
              <div className="rounded-2xl bg-accent-soft p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent-strong">
                  <CornerDownRight className="size-3.5" aria-hidden /> Parked - next step
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words">{s.parkNote}</p>
                <Button asChild variant="secondary" size="sm" className="mt-2">
                  <Link to={s.taskId ? `/focus?task=${s.taskId}` : "/focus"}>
                    <Play /> Pick up from here
                  </Link>
                </Button>
              </div>
            )}
            <p className="text-[13px] text-muted">
              {s.depth === "SHALLOW" ? "Marked as shallow work (admin, email, light tasks)." : "Marked as deep work (one demanding task)."}
              {s.ritualDone ? " You did the full start routine before this session." : ""}
            </p>
            {s.taskId && (
              <p className="flex items-center gap-2">
                <ListChecks className="size-4 text-muted" aria-hidden /> <span className="text-muted">Task:</span> {s.taskTitle ?? "Task"}
              </p>
            )}
            {s.goalId && (
              <p className="flex items-center gap-2">
                <Flag className="size-4 text-muted" aria-hidden /> <span className="text-muted">Goal:</span>
                <Link to={`/goals/${s.goalId}`} className="font-medium text-accent-strong hover:underline">
                  {s.goalTitle ?? "Open goal"}
                </Link>
              </p>
            )}
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button asChild variant="accent">
          <Link to="/focus">
            <Play /> Start another session
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/today">
            <ArrowLeft /> Back to today
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/focus/history">Focus history</Link>
        </Button>
      </div>
    </div>
  );
}
