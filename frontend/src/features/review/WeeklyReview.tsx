import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, CalendarRange, ChevronLeft, ChevronRight, Flag, History, Lock, Minus, Pencil, Scissors, Sprout } from "lucide-react";
import { http, ApiError, errorMessage } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import type { WeekNumbers, WeeklyDecision, WeeklyReview as WeeklyReviewData } from "@/lib/types";
import { KIND_LABELS, LEVEL_LABELS, addDays, isoDate, minutes, mondayOf, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/input";
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, Pill, ProgressBar, Segmented, Skeleton } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Note, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";

interface WeeklyListItem {
  id: string;
  weekStart: string;
  wins: string | null;
  nextFocus: string | null;
  updatedAt: string;
}

function fieldError(err: unknown, f: string): string | undefined {
  return err instanceof ApiError ? err.fields[f] : undefined;
}

const FIELDS = [
  { key: "wins", label: "Wins", placeholder: "What went well? Small wins count." },
  { key: "challenges", label: "Challenges", placeholder: "What got in the way?" },
  { key: "lessons", label: "Lessons", placeholder: "What did you learn about how you work?" },
  { key: "nextFocus", label: "Next week's focus", placeholder: "One or two things that matter most" },
] as const;

type FormKey = (typeof FIELDS)[number]["key"];

// "User-reported improvement": admins only ever see an aggregate of 5+ people.
const RATINGS = [
  { value: 1, label: "Much worse" },
  { value: 2, label: "A bit worse" },
  { value: 3, label: "About the same" },
  { value: 4, label: "A bit better" },
  { value: 5, label: "Much better" },
] as const;

function weekRange(monday: string) {
  return `${shortDate(monday)} - ${shortDate(addDays(monday, 6))}`;
}

export default function WeeklyReview() {
  const params = useParams<{ date?: string }>();
  const navigate = useNavigate();
  const thisWeek = mondayOf(isoDate());
  const weekStart = mondayOf(params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : isoDate());

  const q = useQuery({ queryKey: ["weekly", weekStart], queryFn: () => http.get<WeeklyReviewData>(`/reviews/weekly/${weekStart}`) });
  const list = useQuery({ queryKey: ["weekly", "list"], queryFn: () => http.get<WeeklyListItem[]>("/reviews/weekly") });

  const [form, setForm] = useState<Record<FormKey, string>>({ wins: "", challenges: "", lessons: "", nextFocus: "" });
  const [rating, setRating] = useState<number | null>(null);
  const [view, setView] = useState<"live" | "saved">("live");
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [step, setStep] = useState(0);
  useEffect(() => setStep(0), [weekStart]);

  useEffect(() => {
    const r = q.data?.review;
    setForm({ wins: r?.wins ?? "", challenges: r?.challenges ?? "", lessons: r?.lessons ?? "", nextFocus: r?.nextFocus ?? "" });
    setRating(r?.selfRating ?? null);
    setView(r?.snapshot ? "saved" : "live");
    const init: Record<string, Choice> = {};
    (r?.decisions ?? []).forEach((d) => {
      init[`${d.type}:${d.id}`] = d.decision;
    });
    setChoices(init);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data?.weekStart, q.data?.review?.updatedAt]);

  const candidates: WeeklyDecision[] = q.data
    ? [
        ...q.data.habits.map((h) => ({ type: "HABIT" as const, id: h.id, title: h.title, decision: choices[`HABIT:${h.id}`] ?? "KEEP" })),
        ...q.data.goals.map((g) => ({ type: "GOAL" as const, id: g.id, title: g.title, decision: choices[`GOAL:${g.id}`] ?? "KEEP" })),
      ]
    : [];
  // earlier decisions about items that are no longer listed (e.g. a dropped goal) stay on the review's record
  const listed = new Set(candidates.map((c) => `${c.type}:${c.id}`));
  const carried = (q.data?.review?.decisions ?? []).filter((d) => !listed.has(`${d.type}:${d.id}`));
  const changes = [...candidates.filter((c) => c.decision !== "KEEP"), ...carried.filter((c) => c.decision !== "KEEP")];
  const stopping = changes.filter((c) => c.decision === "PAUSE" || c.decision === "DROP");

  const save = useAction(
    () => {
      // the server accepts up to 30 decisions; real changes go first, "keep" fills the rest
      const decisions = [...changes, ...candidates.filter((c) => c.decision === "KEEP")].slice(0, 30);
      return http.put<WeeklyReviewData>(`/reviews/weekly/${weekStart}`, {
        wins: form.wins.trim() || null,
        challenges: form.challenges.trim() || null,
        lessons: form.lessons.trim() || null,
        nextFocus: form.nextFocus.trim() || null,
        decisions,
        selfRating: rating,
      });
    },
    {
      invalidate: [["weekly"], ["growth"], ["dashboard"], ["habits"], ["habit"], ["goals"], ["goal"], ["plan"]],
      success: "Weekly review saved",
      onSuccess: () => setConfirmOpen(false),
    },
  );

  const submit = () => {
    if (stopping.length) setConfirmOpen(true);
    else save.mutate();
  };

  const go = (monday: string) => navigate(monday === thisWeek ? "/review/weekly" : `/review/weekly/${monday}`);

  const snapshot = q.data?.review?.snapshot ?? null;
  const numbers: WeekNumbers | undefined = view === "saved" && snapshot ? snapshot : q.data?.numbers;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Reflection"
        title="Weekly review"
        description="Ten minutes, three steps: look back, let go of what doesn't fit, choose next week's focus."
      />

      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="icon" aria-label="Previous week" onClick={() => go(addDays(weekStart, -7))}>
          <ChevronLeft />
        </Button>
        <div className="text-center">
          <p className="font-display text-xl font-semibold">{weekStart === thisWeek ? "This week" : weekRange(weekStart)}</p>
          <p className="text-xs text-muted">{weekStart === thisWeek ? weekRange(weekStart) : "Week starting Monday"}</p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Next week" disabled={weekStart >= thisWeek} onClick={() => go(addDays(weekStart, 7))}>
          <ChevronRight />
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_280px]">
        <div className="min-w-0 space-y-6">
          {q.isLoading ? (
            <>
              <Skeleton className="h-48 rounded-3xl" />
              <Skeleton className="h-72 rounded-3xl" />
            </>
          ) : q.isError || !q.data || !numbers ? (
            <Card>
              <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
            </Card>
          ) : (
            <>
              <ReviewSteps step={step} onStep={setStep} />
              {step === 0 && (
              <>
              <Card>
                <CardHeader
                  title="The week in numbers"
                  description={`${shortDate(numbers.from)} - ${shortDate(numbers.to)}, compared with the week before`}
                  action={
                    snapshot ? (
                      <Segmented
                        size="sm"
                        label="Which numbers"
                        value={view}
                        onChange={setView}
                        options={[
                          { value: "saved", label: "As saved" },
                          { value: "live", label: "Live" },
                        ]}
                      />
                    ) : null
                  }
                />
                <div className="space-y-4 p-5">
                  <NumbersGrid n={numbers} />
                  <Note>
                    {snapshot
                      ? `Numbers are saved with your review (frozen snapshot from ${shortDate(q.data.review!.updatedAt)}), so later edits to old records don't rewrite your history. "Live" shows today's calculation.`
                      : "When you save this review, these numbers are saved with it as a frozen snapshot."}{" "}
                    Focus minutes are time inside focus sessions; deep work is the part of that time in sessions you marked as deep. Highlights done
                    counts evening reviews where you answered "Yes" to your daily highlight. Habit consistency is the share of scheduled habit days kept.
                  </Note>
                  <p className="rounded-2xl bg-info-soft px-4 py-3 text-sm text-info">
                    <span className="font-semibold">Worth a moment:</span> is each number you track still measuring what you care about? A number is a
                    stand-in for something real - if chasing it has started to replace the real aim, change what you track.
                  </p>
                </div>
              </Card>

              <IdentityCard items={q.data.identityEvidence} />

              <details className="group rounded-3xl border border-border bg-surface">
                <summary className="cursor-pointer list-none px-5 py-4 text-sm font-medium text-muted hover:text-fg [&::-webkit-details-marker]:hidden">
                  More detail: time, distractions, milestones, habits, goals
                </summary>
                <div className="space-y-6 border-t border-border p-4">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader title="Where time went" description="Tracked time by kind" />
                  <div className="p-5">
                    {numbers.timeByKind.length === 0 ? (
                      <p className="text-sm text-muted">No time tracked this week.</p>
                    ) : (
                      <div style={{ height: Math.max(140, numbers.timeByKind.length * 36) }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={numbers.timeByKind.map((t) => ({ name: KIND_LABELS[t.kind] ?? t.kind, minutes: t.minutes }))} layout="vertical" margin={{ left: 8, right: 16 }}>
                            <XAxis type="number" {...chartAxis} hide />
                            <YAxis type="category" dataKey="name" {...chartAxis} width={110} />
                            <Tooltip {...chartTooltip} formatter={(v: number) => minutes(v)} />
                            <Bar dataKey="minutes" radius={[0, 8, 8, 0]} barSize={18}>
                              {numbers.timeByKind.map((_, i) => (
                                <Cell key={i} fill={chart(i)} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                </Card>
                <Card>
                  <CardHeader title="Top distractions" />
                  <div className="p-5">
                    {numbers.topDistractions.length === 0 ? (
                      <p className="text-sm text-muted">No distractions noted.</p>
                    ) : (
                      <ul className="space-y-2 text-sm">
                        {numbers.topDistractions.map((d) => (
                          <li key={d.label} className="flex justify-between gap-2">
                            <span>{d.label}</span>
                            <span className="tabular text-muted">{d.count}×</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <h3 className="mb-2 mt-5 text-sm font-semibold">Milestones reached</h3>
                    {numbers.milestonesDone.length === 0 ? (
                      <p className="text-sm text-muted">None this week.</p>
                    ) : (
                      <ul className="space-y-2 text-sm">
                        {numbers.milestonesDone.map((m, i) => (
                          <li key={i} className="flex gap-2">
                            <Flag className="mt-0.5 size-4 shrink-0 text-success" />
                            <span>
                              {m.title}
                              <span className="block text-xs text-muted">{m.goal}</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Card>
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader title="Habits" description="Consistency over the last 7 days" />
                  <div className="p-5">
                    {q.data.habits.length === 0 ? (
                      <p className="text-sm text-muted">
                        No active habits. <Link to="/habits/new" className="text-accent-strong hover:underline">Add one</Link>
                      </p>
                    ) : (
                      <ul className="space-y-3">
                        {q.data.habits.map((h) => (
                          <li key={h.id}>
                            <Link to={`/habits/${h.id}`} className="block rounded-xl hover:bg-surface-2">
                              <div className="flex justify-between gap-2 text-sm">
                                <span className="truncate">{h.title}</span>
                                <span className="tabular text-muted">{h.scheduled ? `${h.consistency}%` : "not scheduled"}</span>
                              </div>
                              <ProgressBar value={h.consistency} className="mt-1.5" label={`${h.title} consistency`} />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Card>
                <Card>
                  <CardHeader title="Active goals" />
                  <div className="p-5">
                    {q.data.goals.length === 0 ? (
                      <p className="text-sm text-muted">
                        No active goals. <Link to="/goals" className="text-accent-strong hover:underline">Set one</Link>
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {q.data.goals.map((g) => (
                          <li key={g.id}>
                            <Link to={`/goals/${g.id}`} className="block rounded-xl px-2 py-1.5 hover:bg-surface-2">
                              <span className="block text-sm font-medium">{g.title}</span>
                              <span className="text-xs text-muted">
                                {LEVEL_LABELS[g.level] ?? g.level}
                                {g.targetDate ? ` · target ${shortDate(g.targetDate)}` : ""}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Card>
              </div>

                </div>
              </details>
              <StepNav onNext={() => setStep(1)} nextLabel="Next: keep, shrink or drop" />
              </>
              )}

              {step === 1 && (
              <>
              <StopDoingCard
                habits={q.data.habits}
                goals={q.data.goals}
                choices={choices}
                onChoose={(key, c) => setChoices((s) => ({ ...s, [key]: c }))}
                saved={q.data.review?.decisions ?? []}
              />
              <StepNav onBack={() => setStep(0)} onNext={() => setStep(2)} nextLabel="Next: reflect" />
              </>
              )}

              {step === 2 && (

              <Card>
                <CardHeader
                  title="Your reflection"
                  description="A few honest lines are enough."
                  action={q.data.review ? <Pill className="bg-success-soft text-success">Saved {shortDate(q.data.review.updatedAt)}</Pill> : null}
                />
                <form
                  className="space-y-5 p-5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                  }}
                >
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    {FIELDS.map((f) => (
                      <Field key={f.key} label={f.label} htmlFor={`wr-${f.key}`} error={fieldError(save.error, f.key)}>
                        <Textarea
                          id={`wr-${f.key}`}
                          maxLength={2000}
                          value={form[f.key]}
                          placeholder={f.placeholder}
                          onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                        />
                      </Field>
                    ))}
                  </div>
                  <fieldset>
                    <legend className="mb-2 text-sm font-medium">Compared with last week, how are things going? <span className="font-normal text-muted">(optional)</span></legend>
                    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Self-rating compared with last week">
                      {RATINGS.map((o) => (
                        <button
                          key={o.value}
                          type="button"
                          role="radio"
                          aria-checked={rating === o.value}
                          onClick={() => setRating(rating === o.value ? null : o.value)}
                          className={cn(
                            "rounded-full border px-3 py-1.5 text-sm transition-colors",
                            rating === o.value ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2",
                          )}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Note className="flex items-center gap-1.5">
                      <Lock className="size-3.5" /> Private to you.                      {changes.length > 0 && (
                        <span>
                          {" "}
                          Includes {changes.length} "stop doing" choice{changes.length === 1 ? "" : "s"}.
                        </span>
                      )}
                    </Note>
                    <div className="flex gap-2">
                      <Button type="button" variant="ghost" onClick={() => setStep(1)}>
                        <ChevronLeft /> Back
                      </Button>
                      <Button type="submit" variant="accent" loading={save.isPending}>
                        {q.data.review ? "Update review" : "Save review"}
                      </Button>
                    </div>
                  </div>
                </form>
              </Card>
              )}

              <ConfirmDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                title="Apply these changes now?"
                description={`Saving applies: ${stopping
                  .map((c) => `${c.decision === "PAUSE" ? "pause" : "drop"} "${c.title}"`)
                  .join(", ")} (anything already paused or dropped stays that way). Paused items can be resumed any time; dropped habits are archived and dropped goals are kept in your history.`}
                confirmLabel="Save review"
                destructive={false}
                loading={save.isPending}
                onConfirm={() => save.mutate()}
              />
            </>
          )}
        </div>

        <Card className="self-start">
          <CardHeader title={<span className="flex items-center gap-2"><History className="size-4" /> Past reviews</span>} />
          <div className="p-3">
            {list.isLoading ? (
              <div className="space-y-2 p-2">
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
              </div>
            ) : list.isError ? (
              <ErrorState message="Couldn't load past reviews." onRetry={() => list.refetch()} />
            ) : (list.data ?? []).length === 0 ? (
              <EmptyState icon={<CalendarRange />} title="No reviews yet" description="Your saved weekly reviews will appear here." className="py-6" />
            ) : (
              <ul className="space-y-1">
                {(list.data ?? []).map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => go(r.weekStart)}
                      className={cn("w-full cursor-pointer rounded-xl px-3 py-2 text-left hover:bg-surface-2", r.weekStart === weekStart && "bg-surface-2")}
                    >
                      <span className="block text-sm font-medium">{weekRange(r.weekStart)}</span>
                      {(r.nextFocus || r.wins) && <span className="line-clamp-2 text-xs text-muted">{r.nextFocus ?? r.wins}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

type Choice = WeeklyDecision["decision"];

const CHOICES: { value: Choice; label: string }[] = [
  { value: "KEEP", label: "Keep" },
  { value: "SHRINK", label: "Shrink" },
  { value: "PAUSE", label: "Pause" },
  { value: "DROP", label: "Drop" },
];

const CHOICE_TEXT: Record<Choice, string> = {
  KEEP: "Kept",
  SHRINK: "Shrink",
  PAUSE: "Paused",
  DROP: "Dropped",
};

const CHOICE_TONE: Record<Choice, string> = {
  KEEP: "bg-surface-2 text-muted",
  SHRINK: "bg-info-soft text-info",
  PAUSE: "bg-warning-soft text-warning",
  DROP: "bg-surface-2 text-fg",
};

function IdentityCard({ items }: { items: WeeklyReviewData["identityEvidence"] }) {
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Sprout className="size-4 text-success" aria-hidden /> Who you are becoming
          </span>
        }
        description="Every time you keep a habit - even the small version - it's a vote for the person you want to be."
      />
      <div className="p-5">
        {items.length === 0 ? (
          <p className="text-sm text-muted">
            Give a habit an identity statement (for example "I am someone who moves every day") and this card will collect the evidence for it.{" "}
            <Link to="/habits" className="font-semibold text-accent-strong hover:underline">
              Open habits
            </Link>
          </p>
        ) : (
          <ul className="space-y-3">
            {items.map((it, i) => {
              const n = Number(it.evidence);
              return (
                <li key={`${it.title}-${i}`} className="rounded-2xl bg-surface-2 p-4">
                  <p className="font-medium">"{it.identity}"</p>
                  <p className="mt-1 text-sm text-muted">
                    {n > 0 ? (
                      <>
                        <span className="font-semibold text-success">
                          {n} piece{n === 1 ? "" : "s"} of evidence
                        </span>{" "}
                        this week from {it.title}.
                      </>
                    ) : (
                      <>No evidence logged yet this week from {it.title} - one small repetition is enough to start the count again.</>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        <Note className="mt-3">Evidence = days you logged the habit as done or as its small version this week.</Note>
      </div>
    </Card>
  );
}

function StopDoingCard({
  habits,
  goals,
  choices,
  onChoose,
  saved,
}: {
  habits: WeeklyReviewData["habits"];
  goals: WeeklyReviewData["goals"];
  choices: Record<string, Choice>;
  onChoose: (key: string, c: Choice) => void;
  saved: WeeklyDecision[];
}) {
  const savedChanges = saved.filter((d) => d.decision !== "KEEP");
  const keptCount = saved.length - savedChanges.length;
  const rows: { key: string; type: "HABIT" | "GOAL"; id: string; title: string; meta: string; edit: string }[] = [
    ...habits.map((h) => ({
      key: `HABIT:${h.id}`,
      type: "HABIT" as const,
      id: h.id,
      title: h.title,
      meta: h.scheduled ? `Habit · ${h.consistency}% consistency` : "Habit · not scheduled this week",
      edit: `/habits/${h.id}/edit`,
    })),
    ...goals.map((g) => ({
      key: `GOAL:${g.id}`,
      type: "GOAL" as const,
      id: g.id,
      title: g.title,
      meta: `Goal · ${LEVEL_LABELS[g.level] ?? g.level}`,
      edit: `/goals/${g.id}`,
    })),
  ];
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Scissors className="size-4" aria-hidden /> Stop doing
          </span>
        }
        description="If you were starting fresh today, would you take each of these on? Fewer commitments, done well, beat many done halfway."
      />
      <div className="space-y-4 p-5">
        {savedChanges.length > 0 || keptCount > 0 ? (
          <div className="rounded-2xl bg-surface-2 p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Decided in this review</p>
            {savedChanges.length > 0 ? (
              <ul className="mt-2 space-y-1.5">
                {savedChanges.map((d) => (
                  <li key={`${d.type}:${d.id}`} className="flex flex-wrap items-center gap-2">
                    <Pill className={CHOICE_TONE[d.decision]}>{CHOICE_TEXT[d.decision]}</Pill>
                    <Link to={d.type === "HABIT" ? `/habits/${d.id}` : `/goals/${d.id}`} className="min-w-0 break-words hover:underline">
                      {d.title}
                    </Link>
                    <span className="text-xs text-muted">{d.type === "HABIT" ? "habit" : "goal"}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {keptCount > 0 && (
              <p className={cn("text-muted", savedChanges.length > 0 && "mt-2")}>
                {keptCount} item{keptCount === 1 ? "" : "s"} kept as they were.
              </p>
            )}
          </div>
        ) : null}

        {rows.length === 0 ? (
          <p className="text-sm text-muted">No active habits or goals to look at right now.</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((r) => {
              const c = choices[r.key] ?? "KEEP";
              return (
                <li key={r.key} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium">{r.title}</p>
                    <p className="text-xs text-muted">{r.meta}</p>
                    {c === "SHRINK" && (
                      <Link to={r.edit} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-accent-strong hover:underline">
                        <Pencil className="size-3" aria-hidden /> Resize it now
                      </Link>
                    )}
                  </div>
                  <Segmented size="sm" label={`Decision for ${r.title}`} value={c} onChange={(v) => onChoose(r.key, v)} options={CHOICES} className="self-start sm:self-auto" />
                </li>
              );
            })}
          </ul>
        )}
        <Note>
          Keep leaves it as is. Shrink means make it smaller (a shorter habit, a later or narrower goal) - use the edit link to resize it. Pause and Drop
          take effect when you save the review: paused items can be resumed any time, dropped habits are archived and dropped goals stay in your history.
          Letting go of something on purpose is a decision, not a failure.
        </Note>
      </div>
    </Card>
  );
}

function Delta({ value, unit = "", previous }: { value: number | null | undefined; unit?: string; previous?: string }) {
  if (value === null || value === undefined) {
    return previous ? <span>last week {previous}</span> : <span>no comparison</span>;
  }
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  return (
    <span className="inline-flex items-center gap-0.5">
      <Icon className="size-3.5" />
      {value > 0 ? "+" : ""}
      {value}
      {unit} vs last week
    </span>
  );
}

function NumbersGrid({ n }: { n: WeekNumbers }) {
  const d = n.delta ?? {};
  const p = n.previous;
  const tiles: { label: string; value: string; hint: ReactNode }[] = [
    { label: "Time in focus sessions", value: minutes(n.focusMinutes), hint: <Delta value={d.focusMinutes} unit=" min" /> },
    { label: "Focus sessions", value: String(n.focusSessions), hint: <Delta value={d.focusSessions} /> },
    {
      label: "Average session",
      value: minutes(n.avgFocusMinutes),
      hint: <Delta value={d.avgFocusMinutes} unit=" min" previous={p ? minutes(p.avgFocusMinutes) : undefined} />,
    },
    { label: "Tasks done", value: String(n.tasksDone), hint: <Delta value={d.tasksDone} /> },
    { label: "Learning", value: minutes(n.learningMinutes), hint: <Delta value={d.learningMinutes} unit=" min" /> },
    { label: "Distractions noted", value: String(n.distractions), hint: <Delta value={d.distractions} /> },
    {
      label: "Habit consistency",
      value: n.habitConsistency === null ? "—" : `${n.habitConsistency}%`,
      hint: <Delta value={d.habitConsistency} unit=" pts" />,
    },
    {
      label: "Habit days",
      value: `${n.habitDone} kept`,
      hint: `${n.habitPartial} small version · ${n.habitMissed} missed`,
    },
    {
      label: "Deep work",
      value: n.deepMinutes === undefined || n.deepMinutes === null ? "—" : minutes(n.deepMinutes),
      hint:
        n.deepMinutes === undefined || n.deepMinutes === null ? (
          "not in this snapshot"
        ) : (
          <Delta value={d.deepMinutes} unit=" min" previous={p && p.deepMinutes !== undefined ? minutes(p.deepMinutes) : undefined} />
        ),
    },
    {
      label: "Highlights done",
      value: n.highlightsDone === undefined || n.highlightsDone === null ? "—" : `${n.highlightsDone} day${n.highlightsDone === 1 ? "" : "s"}`,
      hint:
        n.highlightsDone === undefined || n.highlightsDone === null ? (
          "not in this snapshot"
        ) : (
          <Delta value={d.highlightsDone} previous={p && p.highlightsDone !== undefined ? `${p.highlightsDone} days` : undefined} />
        ),
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-2xl border border-border bg-surface p-4">
          <div className="text-xs font-medium text-muted">{t.label}</div>
          <div className="mt-1 font-display text-2xl font-semibold tabular">{t.value}</div>
          <div className="mt-0.5 text-xs text-muted">{t.hint}</div>
        </div>
      ))}
    </div>
  );
}

const STEPS = ["Look back", "Keep, shrink or drop", "Reflect & next week"];

/** Guided, one thing at a time: numbers first, then the "would I start this today?" question, then words. */
function ReviewSteps({ step, onStep }: { step: number; onStep: (n: number) => void }) {
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Review steps">
      {STEPS.map((s, i) => (
        <li key={s}>
          <button
            type="button"
            onClick={() => onStep(i)}
            aria-current={step === i ? "step" : undefined}
            className={cn(
              "flex w-full cursor-pointer items-center gap-2 rounded-2xl border px-3 py-2.5 text-left text-sm transition-colors",
              step === i ? "border-accent bg-accent-soft font-semibold text-accent-strong" : "border-border bg-surface text-muted hover:text-fg",
            )}
          >
            <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold", step === i ? "bg-accent text-accent-fg" : "bg-surface-2")}>
              {i + 1}
            </span>
            <span className="min-w-0 truncate">{s}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function StepNav({ onBack, onNext, nextLabel }: { onBack?: () => void; onNext: () => void; nextLabel: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-2">
      {onBack ? (
        <Button variant="ghost" onClick={onBack}>
          <ChevronLeft /> Back
        </Button>
      ) : (
        <span />
      )}
      <Button variant="accent" onClick={() => { onNext(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
        {nextLabel} <ChevronRight />
      </Button>
    </div>
  );
}