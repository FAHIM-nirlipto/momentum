import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, Brain, ChevronDown, ChevronRight, Clock, GraduationCap, Layers, Plus } from "lucide-react";
import { http } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import type { LearningPathSummary, LearningReview, LearningReviews, SkillTrack } from "@/lib/types";
import { dateLabel, isoDate, label, minutes, shortDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/input";
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, Pill, ProgressBar, Skeleton } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note, StatTile, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";
import { ACTIVITIES, LEVELS, NewPathForm, activityLabel, useLearningReviews } from "./academyUi";

interface AcademyAnalytics {
  byActivity: { activity: string; minutes: number }[];
  daily: { date: string; minutes: number }[];
  byPath: { title: string; minutes: number; weeklyTarget: number }[];
  projectsDone: number;
  modulesMastered: number;
}

const ACTION_TEXT = { CONTINUE: "Continue", ASSESS: "Check yourself", START: "Start" } as const;

function PathCard({ p }: { p: LearningPathSummary }) {
  const pct = p.itemsTotal ? (p.itemsDone / p.itemsTotal) * 100 : 0;
  const weekPct = p.weeklyMinutes ? Math.min(100, (p.minutesThisWeek / p.weeklyMinutes) * 100) : 0;
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/academy/paths/${p.id}`} className="font-semibold hover:underline">
            {p.title}
          </Link>
          <p className="mt-0.5 text-xs text-muted">
            {LEVELS[p.currentLevel]} <ArrowRight className="inline size-3" aria-label="to" /> {LEVELS[p.targetLevel]}
          </p>
        </div>
        {p.status !== "ACTIVE" && <Pill className="bg-surface-2 text-muted">{p.status.toLowerCase()}</Pill>}
      </div>
      <div className="mt-4 space-y-3 text-sm">
        <div>
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>Items done</span>
            <span className="tabular">
              {p.itemsDone} / {p.itemsTotal}
            </span>
          </div>
          <ProgressBar value={pct} label="Items done" />
        </div>
        <div>
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>Last 7 days</span>
            <span className="tabular">
              {minutes(p.minutesThisWeek)} of {minutes(p.weeklyMinutes)}
            </span>
          </div>
          <ProgressBar value={weekPct} label="Minutes this week" />
        </div>
        <p className="text-xs text-muted">
          {p.modulesMastered} of {p.modulesTotal} modules mastered (passed a check)
        </p>
      </div>
      {p.next ? (
        <div className="mt-4 space-y-2">
          <Link
            to={`/academy/paths/${p.id}`}
            className="flex items-center justify-between gap-2 rounded-2xl bg-accent-soft px-3 py-2.5 text-sm text-accent-strong hover:opacity-90"
          >
            <span className="min-w-0">
              <span className="block text-xs font-semibold uppercase tracking-wide">{ACTION_TEXT[p.next.action]}</span>
              <span className="line-clamp-2">{p.next.title}</span>
            </span>
            <ArrowRight className="size-4 shrink-0" aria-hidden />
          </Link>
          {/* Learn by doing (Powerful Focus day 6): logging practice is one tap from the card. */}
          <Button asChild variant="ghost" size="sm" className="w-full">
            <Link to={`/academy/paths/${p.id}/session${p.next.id ? `?item=${p.next.id}` : ""}`}>Log a practice session</Link>
          </Button>
        </div>
      ) : (
        <Button asChild variant="outline" size="sm" className="mt-4 self-start">
          <Link to={`/academy/paths/${p.id}`}>Open path</Link>
        </Button>
      )}
    </Card>
  );
}

const RECALL: { value: Recall; label: string; hint: string }[] = [
  { value: "EASY", label: "Easy", hint: "Came back quickly" },
  { value: "OK", label: "OK", hint: "Got there with some effort" },
  { value: "HARD", label: "Hard", hint: "Mostly blank or shaky" },
];

type Recall = "EASY" | "OK" | "HARD";

function ReviewDialog({ review, onClose }: { review: LearningReview | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<string[]>([]);
  useEffect(() => {
    if (review) setAnswers((review.checks?.length ? review.checks : [""]).map(() => ""));
  }, [review]);

  const rate = useAction((recall: Recall) => http.post<LearningReviews>(`/academy/reviews/${review!.id}`, { recall }), {
    invalidate: [["dashboard"], ["growth"]],
    success: "Review recorded",
    onSuccess: (d, recall) => {
      qc.setQueryData(["academy", "reviews"], d);
      if (recall === "HARD") toast.message("Next review moved closer - in about 2 days.");
      onClose();
    },
  });

  const checks = review?.checks ?? [];
  return (
    <Dialog open={!!review} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>Review: {review?.moduleTitle}</DialogTitle>
          <DialogDescription>
            {review?.pathTitle} · round {review?.round}. Answer from memory first - no notes. Then check your material and rate how it went.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 overflow-y-auto px-5 pb-5">
          <ol className="space-y-4">
            {(checks.length ? checks : ["What are the main ideas of this module, in your own words?"]).map((c, i) => (
              <li key={i}>
                <Field label={`${i + 1}. ${c}`} htmlFor={`rv-${i}`} hint={i === 0 ? "Optional and private - writing it down just makes the recall more honest. It isn't saved." : undefined}>
                  <Textarea
                    id={`rv-${i}`}
                    className="min-h-16"
                    maxLength={2000}
                    value={answers[i] ?? ""}
                    onChange={(e) => setAnswers((a) => a.map((x, j) => (j === i ? e.target.value : x)))}
                  />
                </Field>
              </li>
            ))}
          </ol>
          <div className="space-y-2 border-t border-border pt-4">
            <p className="text-sm font-medium">How well did it come back?</p>
            <div className="grid grid-cols-3 gap-2">
              {RECALL.map((r) => (
                <Button
                  key={r.value}
                  variant={r.value === "OK" ? "accent" : "outline"}
                  className="h-auto flex-col gap-0.5 py-2.5"
                  disabled={rate.isPending}
                  onClick={() => rate.mutate(r.value)}
                >
                  <span>{r.label}</span>
                  <span className="text-[11px] font-normal opacity-80">{r.hint}</span>
                </Button>
              ))}
            </div>
            <Note>Hard brings the next review closer (about 2 days), so the weak spots get another look soon. Easy and OK keep the schedule.</Note>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SpacedReviews() {
  const q = useLearningReviews();
  const [active, setActive] = useState<LearningReview | null>(null);
  const [showUpcoming, setShowUpcoming] = useState(false);
  const [allDue, setAllDue] = useState(false);
  const today = isoDate();

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold">
        <Brain className="size-4 text-accent-strong" aria-hidden /> Spaced reviews
      </h2>
      {q.isLoading ? (
        <Skeleton className="h-28" />
      ) : q.isError || !q.data ? (
        <ErrorState message="Couldn't load your reviews." onRetry={() => q.refetch()} />
      ) : (
        <Card>
          <div className="space-y-4 p-5">
            <p className="text-sm text-muted">{q.data.note}</p>
            {q.data.due.length === 0 ? (
              q.data.upcoming.length === 0 ? (
                <EmptyState
                  icon={<Brain />}
                  title="No reviews yet"
                  description="Reviews appear here after you finish a module: a few short recall sessions at growing gaps (a day, a few days, a week, then longer) so it sticks."
                  className="py-6"
                />
              ) : (
                <p className="rounded-2xl bg-success-soft px-4 py-3 text-sm text-success">Nothing due today. Your next review is on {dateLabel(q.data.upcoming[0].dueDate)}.</p>
              )
            ) : (
              <ul className="space-y-2">
                {(allDue ? q.data.due : q.data.due.slice(0, 1)).map((r) => (
                  <li key={r.id} className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="break-words font-medium">{r.moduleTitle}</p>
                      <p className="text-xs text-muted">
                        <Link to={`/academy/paths/${r.pathId}`} className="hover:underline">
                          {r.pathTitle}
                        </Link>{" "}
                        · round {r.round} ·{r.dueDate >= today ? "due today" : `ready since ${shortDate(r.dueDate)}`}
                      </p>
                    </div>
                    <Button variant="accent" size="sm" className="self-start sm:self-auto" onClick={() => setActive(r)}>
                      Review now
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {!allDue && q.data.due.length > 1 && (
              <button type="button" onClick={() => setAllDue(true)} className="cursor-pointer text-sm font-semibold text-accent-strong hover:underline">
                {q.data.due.length - 1} more ready - one at a time is fine
              </button>
            )}
            {q.data.upcoming.length > 0 && (
              <div>
                <button
                  type="button"
                  aria-expanded={showUpcoming}
                  onClick={() => setShowUpcoming((s) => !s)}
                  className="flex cursor-pointer items-center gap-1 text-sm font-semibold text-accent-strong hover:underline"
                >
                  {showUpcoming ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                  Coming up in the next 14 days ({q.data.upcoming.length})
                </button>
                {showUpcoming && (
                  <ul className="mt-2 divide-y divide-border text-sm">
                    {q.data.upcoming.map((r) => (
                      <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
                        <span className="min-w-0">
                          <span className="break-words">{r.moduleTitle}</span>
                          <span className="block text-xs text-muted">
                            {r.pathTitle} · round {r.round}
                          </span>
                        </span>
                        <span className="text-xs text-muted">{dateLabel(r.dueDate)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </Card>
      )}
      <ReviewDialog review={active} onClose={() => setActive(null)} />
    </section>
  );
}

function AnalyticsStrip() {
  const q = useQuery({ queryKey: ["academy", "analytics", 30], queryFn: () => http.get<AcademyAnalytics>("/academy/analytics", { days: 30 }) });
  if (q.isLoading) return <Skeleton className="h-40" />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const a = q.data;
  const total = a.byActivity.reduce((s, x) => s + Number(x.minutes), 0);
  const active = a.byActivity.filter((x) => ACTIVITIES.find((y) => y.value === x.activity)?.active).reduce((s, x) => s + Number(x.minutes), 0);
  const data = a.byActivity.map((x) => ({ ...x, minutes: Number(x.minutes), name: activityLabel(x.activity), active: ACTIVITIES.find((y) => y.value === x.activity)?.active ?? false }));
  return (
    <section className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Learning time" value={minutes(total)} />
        <StatTile label="Active practice" value={total ? `${Math.round((active / total) * 100)}%` : "-"} hint="recall, practice, projects, teaching, review" />
        <StatTile label="Projects finished" value={a.projectsDone} hint="all time, with evidence" />
        <StatTile label="Modules mastered" value={a.modulesMastered} hint="all time, by assessment" />
      </div>
      {data.length > 0 && (
        <Card>
          <CardHeader title="How you learned" description="Minutes by activity. Doing beats watching: practice and recall build skill faster than passive input." />
          <div className="h-52 p-3 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} layout="vertical" margin={{ left: 10, right: 16 }}>
                <CartesianGrid horizontal={false} stroke="var(--border)" />
                <XAxis type="number" {...chartAxis} />
                <YAxis type="category" dataKey="name" width={92} {...chartAxis} />
                <Tooltip {...chartTooltip} formatter={(v) => minutes(Number(v))} />
                <Bar dataKey="minutes" name="Minutes" radius={[0, 6, 6, 0]}>
                  {data.map((d) => (
                    <Cell key={d.activity} fill={d.active ? chart(0) : chart(5)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <Note className="px-5 pb-4">Dark bars are active practice; light bars are reading and video. Time logged is not the same as skill - checks show what you can do.</Note>
        </Card>
      )}
    </section>
  );
}

export default function Academy() {
  const nav = useNavigate();
  const [customOpen, setCustomOpen] = useState(false);
  const paths = useQuery({ queryKey: ["academy", "paths"], queryFn: () => http.get<LearningPathSummary[]>("/academy/paths") });
  const tracks = useQuery({ queryKey: ["academy", "tracks"], queryFn: () => http.get<SkillTrack[]>("/academy/tracks"), staleTime: 5 * 60_000 });

  const grouped = new Map<string, SkillTrack[]>();
  (tracks.data ?? []).forEach((t) => grouped.set(t.category, [...(grouped.get(t.category) ?? []), t]));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Academy"
        title="Build real skills"
        description="Practise more than you read. Your level only rises when you show you can do it."
        actions={
          <Button variant="outline" onClick={() => setCustomOpen(true)}>
            <Plus aria-hidden /> Custom path
          </Button>
        }
      />

      <section className="space-y-3">
        <h2 className="text-[15px] font-semibold">Continue learning</h2>
        {paths.isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-64" />
            <Skeleton className="h-64" />
          </div>
        ) : paths.isError || !paths.data ? (
          <ErrorState onRetry={() => paths.refetch()} />
        ) : paths.data.length === 0 ? (
          <Card>
            <EmptyState
              icon={<GraduationCap />}
              title="No learning paths yet"
              description="Pick a track below, or create your own path and add modules as you go."
              action={
                <Button variant="accent" onClick={() => setCustomOpen(true)}>
                  Create a custom path
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {paths.data.map((p) => (
              <PathCard key={p.id} p={p} />
            ))}
          </div>
        )}
      </section>

      <SpacedReviews />

      <details className="group" open={paths.data?.length === 0 || undefined}>
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden /> Browse tracks
          {tracks.data && <span className="font-normal text-muted">({tracks.data.length})</span>}
        </summary>
      <section className="mt-4 space-y-4">
        {tracks.isLoading ? (
          <Skeleton className="h-48" />
        ) : tracks.isError || !tracks.data ? (
          <ErrorState onRetry={() => tracks.refetch()} />
        ) : tracks.data.length === 0 ? (
          <Card>
            <EmptyState icon={<Layers />} title="No tracks available" description="You can still create a custom path." />
          </Card>
        ) : (
          [...grouped.entries()].map(([cat, list]) => (
            <div key={cat} className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{label(cat)}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((t) => (
                  <Link key={t.code} to={`/academy/tracks/${t.code}`} className="block rounded-3xl border border-border bg-surface p-5 transition-colors hover:bg-surface-2">
                    <p className="font-semibold">{t.title}</p>
                    <p className="mt-1 line-clamp-3 text-sm text-muted">{t.summary}</p>
                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3.5" aria-hidden /> ~{t.estHours} h
                      </span>
                      {t.moduleCount !== undefined && (
                        <span className="inline-flex items-center gap-1">
                          <Layers className="size-3.5" aria-hidden /> {t.moduleCount} modules
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ))
        )}
      </section>
      </details>

      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden /> How you learned - last 30 days
        </summary>
        <div className="mt-4">
          <AnalyticsStrip />
        </div>
      </details>

      <Dialog open={customOpen} onOpenChange={setCustomOpen}>
        <DialogContent sheet>
          <DialogHeader>
            <DialogTitle>Custom learning path</DialogTitle>
            <DialogDescription>Starts empty - you add modules, lessons, exercises and projects yourself.</DialogDescription>
          </DialogHeader>
          <div className="overflow-y-auto px-5 pb-5">
            <NewPathForm submitLabel="Create path" onCreated={(p) => nav(`/academy/paths/${p.id}`)} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
