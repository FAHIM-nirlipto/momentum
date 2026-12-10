import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, CalendarDays, ChevronLeft, ChevronRight, Lock, NotebookPen, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { http, ApiError, errorMessage } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import type { DailyReview as DailyReviewData, JournalEntry } from "@/lib/types";
import { addDays, dateLabel, isoDate, label, minutes } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import {
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  PageHeader,
  Pill,
  Segmented,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/misc";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note, StatTile } from "@/components/layout/Shared";
import { Markdown } from "@/components/Markdown";

function fieldError(err: unknown, f: string): string | undefined {
  return err instanceof ApiError ? err.fields[f] : undefined;
}

const MOOD_WORDS = ["", "Very low", "Low", "Okay", "Good", "Great"];
const ENERGY_WORDS = ["", "Drained", "Low", "Steady", "Good", "Full"];

const PRIVATE_NOTE = "Private. Never shared, never used for anything else.";

/** 1-5 picker with a "not set" state. */
function Scale({ id, label: text, value, onChange, words }: { id: string; label: string; value: number | null; onChange: (v: number | null) => void; words: string[] }) {
  return (
    <div className="space-y-1.5">
      <p id={id} className="text-sm font-medium">
        {text}
        {value ? <span className="ml-2 text-muted">{words[value]}</span> : null}
      </p>
      <div role="radiogroup" aria-labelledby={id} className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} - ${words[n]}`}
            onClick={() => onChange(value === n ? null : n)}
            className={cn(
              "size-10 cursor-pointer rounded-xl border text-sm font-semibold transition-colors",
              value === n ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2",
            )}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

type Highlight = NonNullable<JournalEntry["highlightDone"]>;

const HIGHLIGHT_OPTIONS: { value: Highlight; label: string }[] = [
  { value: "YES", label: "Yes" },
  { value: "PARTLY", label: "Partly" },
  { value: "NO", label: "Not today" },
];

const HIGHLIGHT_REPLY: Record<Highlight, string> = {
  YES: "Nice - that's the day's most important thing done.",
  PARTLY: "Progress counts. What helped, and what got in the way?",
  NO: "That happens. Worth asking: was it the right highlight, or did the day just get away? Tomorrow is a fresh pick.",
};

/** Hint shown under a question (implementation intention for "improve"). */
const QUESTION_HINTS: Partial<Record<keyof ReviewForm, string>> = {
  improve: 'Tip: make it an if-then plan - "If X happens, I will Y." A concrete trigger makes it much easier to follow through.',
};

const QUESTIONS: { key: keyof ReviewForm; label: string; placeholder: string; max: number }[] = [
  { key: "accomplished", label: "One win from today", placeholder: "Big or small - it all counts", max: 2000 },
  { key: "learned", label: "What did I learn?", placeholder: "An idea, a skill, something about yourself", max: 2000 },
  { key: "lostTime", label: "Where did I lose time?", placeholder: "Just notice it - no judgement", max: 1000 },
  { key: "habitsNote", label: "Which habits did I maintain?", placeholder: "Even the small version counts", max: 1000 },
  { key: "distractedBy", label: "What distracted me?", placeholder: "Phone, a thought, a noise...", max: 1000 },
  { key: "improve", label: "One thing to adjust tomorrow", placeholder: "One concrete thing", max: 1000 },
  { key: "grateful", label: "What am I grateful for?", placeholder: "Something or someone today", max: 1000 },
];

/** The two-minute close: one win, one adjustment (Atomic Habits ch. 20 review; Powerful Focus day 7). The rest is optional. */
const CORE_KEYS: (keyof ReviewForm)[] = ["accomplished", "improve"];

function QuestionField({
  x,
  form,
  setForm,
  error,
}: {
  x: (typeof QUESTIONS)[number];
  form: ReviewForm;
  setForm: React.Dispatch<React.SetStateAction<ReviewForm>>;
  error?: string;
}) {
  return (
    <Field label={x.label} htmlFor={`dr-${x.key}`} error={error} hint={QUESTION_HINTS[x.key]}>
      <Textarea
        id={`dr-${x.key}`}
        maxLength={x.max}
        value={form[x.key] as string}
        placeholder={x.placeholder}
        onChange={(e) => setForm((f) => ({ ...f, [x.key]: e.target.value }))}
        className="min-h-20"
      />
    </Field>
  );
}

interface ReviewForm {
  accomplished: string;
  learned: string;
  lostTime: string;
  distractedBy: string;
  habitsNote: string;
  improve: string;
  grateful: string;
  body: string;
  mood: number | null;
  energy: number | null;
  highlightDone: Highlight | null;
}

function toForm(e: JournalEntry | null): ReviewForm {
  return {
    accomplished: e?.accomplished ?? "",
    learned: e?.learned ?? "",
    lostTime: e?.lostTime ?? "",
    distractedBy: e?.distractedBy ?? "",
    habitsNote: e?.habitsNote ?? "",
    improve: e?.improve ?? "",
    grateful: e?.grateful ?? "",
    body: e?.body ?? "",
    mood: e?.mood ?? null,
    energy: e?.energy ?? null,
    highlightDone: e?.highlightDone ?? null,
  };
}

export default function DailyReview() {
  const params = useParams<{ date?: string }>();
  const today = isoDate();
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : today;
  const [tab, setTab] = useState<"review" | "journal">("review");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Reflection"
        title="Evening review"
        description="Two minutes: one win, one adjustment, then you're done for the day."
        actions={
          <Pill className="bg-surface-2 text-muted">
            <Lock className="size-3" /> Private
          </Pill>
        }
      />
      <Tabs value={tab} onValueChange={(v) => setTab(v as "review" | "journal")}>
        <TabsList>
          <TabsTrigger value="review">
            <NotebookPen /> Review
          </TabsTrigger>
          <TabsTrigger value="journal">
            <BookOpen /> Journal
          </TabsTrigger>
        </TabsList>
        <TabsContent value="review" className="mt-5">
          <ReviewTab date={date} today={today} />
        </TabsContent>
        <TabsContent value="journal" className="mt-5">
          <JournalTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---------------------------------------------------------------- review tab

function ReviewTab({ date, today }: { date: string; today: string }) {
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["journal", "daily", date], queryFn: () => http.get<DailyReviewData>(`/journal/daily/${date}`) });
  const [form, setForm] = useState<ReviewForm>(toForm(null));
  const [saved, setSaved] = useState(false);
  const [draftDone, setDraftDone] = useState(false);
  const tomorrow = addDays(date, 1);

  useEffect(() => {
    if (q.data) setForm(toForm(q.data.entry));
    // reset only when the loaded entry changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data?.date, q.data?.entry?.updatedAt]);

  useEffect(() => {
    setSaved(false);
    setDraftDone(false);
  }, [date]);

  const save = useAction(
    () =>
      http.put<DailyReviewData>(`/journal/daily/${date}`, {
        ...Object.fromEntries(QUESTIONS.map((x) => [x.key, (form[x.key] as string).trim() || null])),
        body: form.body.trim() || null,
        mood: form.mood,
        energy: form.energy,
        highlightDone: form.highlightDone,
      }),
    {
      invalidate: [["journal"], ["dashboard"], ["growth"]],
      success: "Review saved",
      onSuccess: () => setSaved(true),
    },
  );

  const draft = useAction(() => http.post(`/plans/day/${tomorrow}/draft`), {
    invalidate: [["plan"], ["dashboard"]],
    success: "Draft ready for tomorrow",
    onSuccess: () => setDraftDone(true),
  });

  const go = (d: string) => navigate(d === today ? "/review/daily" : `/review/daily/${d}`);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="icon" aria-label="Previous day" onClick={() => go(addDays(date, -1))}>
          <ChevronLeft />
        </Button>
        <div className="text-center">
          <p className="font-display text-xl font-semibold">{date === today ? "Today" : dateLabel(date)}</p>
          {date !== today && (
            <button type="button" onClick={() => go(today)} className="cursor-pointer text-xs text-accent-strong hover:underline">
              Back to today
            </button>
          )}
        </div>
        <Button variant="ghost" size="icon" aria-label="Next day" disabled={date >= today} onClick={() => go(addDays(date, 1))}>
          <ChevronRight />
        </Button>
      </div>

      {q.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-40 rounded-3xl" />
          <Skeleton className="h-96 rounded-3xl" />
        </div>
      ) : q.isError || !q.data ? (
        <Card>
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        </Card>
      ) : (
        <>
          <DaySummary data={q.data} />

          <Card>
            <CardHeader
              title="Your reflection"
              description="Answer only what's useful today. Short is fine."
              action={q.data.entry ? <Pill className="bg-success-soft text-success">Saved</Pill> : null}
            />
            <form
              className="space-y-5 p-5"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate();
              }}
            >
              {q.data.summary.plan?.mainOutcome && (
                <div className="space-y-2 rounded-2xl bg-spark-soft p-4">
                  <p id="dr-highlight" className="text-sm font-semibold">
                    Did you do your highlight?
                  </p>
                  <p className="text-sm">
                    <span className="text-muted">Today's highlight: </span>
                    {q.data.summary.plan.mainOutcome}
                  </p>
                  <div role="radiogroup" aria-labelledby="dr-highlight" className="flex flex-wrap gap-2">
                    {HIGHLIGHT_OPTIONS.map((o) => (
                      <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={form.highlightDone === o.value}
                        onClick={() => setForm((f) => ({ ...f, highlightDone: f.highlightDone === o.value ? null : o.value }))}
                        className={cn(
                          "min-h-10 cursor-pointer rounded-xl border px-4 text-sm font-semibold transition-colors",
                          form.highlightDone === o.value ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2",
                        )}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                  {form.highlightDone && <p className="text-[13px] text-muted">{HIGHLIGHT_REPLY[form.highlightDone]}</p>}
                  {fieldError(save.error, "highlightDone") && (
                    <p role="alert" className="text-[13px] text-danger">
                      {fieldError(save.error, "highlightDone")}
                    </p>
                  )}
                </div>
              )}
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {QUESTIONS.filter((x) => CORE_KEYS.includes(x.key)).map((x) => (
                  <QuestionField key={x.key} x={x} form={form} setForm={setForm} error={fieldError(save.error, x.key)} />
                ))}
              </div>
              <div className="flex flex-wrap gap-6">
                <Scale id="dr-mood" label="Mood" value={form.mood} onChange={(v) => setForm((f) => ({ ...f, mood: v }))} words={MOOD_WORDS} />
                <Scale id="dr-energy" label="Energy" value={form.energy} onChange={(v) => setForm((f) => ({ ...f, energy: v }))} words={ENERGY_WORDS} />
              </div>
              <details
                className="rounded-2xl border border-border"
                open={QUESTIONS.some((x) => !CORE_KEYS.includes(x.key) && (form[x.key] as string)) || !!form.body || undefined}
              >
                <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium text-muted hover:text-fg [&::-webkit-details-marker]:hidden">
                  Go deeper (optional) <span className="font-normal">· learned, lost time, distractions, gratitude, notes</span>
                </summary>
                <div className="space-y-5 border-t border-border px-4 py-4">
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    {QUESTIONS.filter((x) => !CORE_KEYS.includes(x.key)).map((x) => (
                      <QuestionField key={x.key} x={x} form={form} setForm={setForm} error={fieldError(save.error, x.key)} />
                    ))}
                  </div>
                  <Field label="Free notes" htmlFor="dr-body" error={fieldError(save.error, "body")} hint="Markdown works: **bold**, lists, links.">
                    <Textarea id="dr-body" maxLength={8000} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} className="min-h-28" />
                  </Field>
                </div>
              </details>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Note className="flex items-center gap-1.5">
                  <Lock className="size-3.5" /> {PRIVATE_NOTE}
                </Note>
                <Button type="submit" variant="accent" loading={save.isPending}>
                  Save review
                </Button>
              </div>
            </form>
          </Card>

          {(saved || q.data.entry) && date >= addDays(today, -1) && (
            <Card className="p-5">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-spark-soft text-spark">
                  <CalendarDays className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Set up {tomorrow === addDays(today, 1) ? "tomorrow" : dateLabel(tomorrow)}</p>
                  <p className="text-sm text-muted">
                    We'll draft a plan from your open priorities{form.improve.trim() ? " and what you want to improve" : ""}. You stay in control - it's a
                    draft until you commit it.
                  </p>
                </div>
                {draftDone ? (
                  <Button asChild variant="accent">
                    <Link to={`/planner/${tomorrow}`}>Open the draft</Link>
                  </Button>
                ) : (
                  <Button variant="accent" onClick={() => draft.mutate()} loading={draft.isPending}>
                    <Sparkles /> Draft tomorrow's plan
                  </Button>
                )}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function DaySummary({ data }: { data: DailyReviewData }) {
  const s = data.summary;
  const tone = (status: string) =>
    status === "DONE" ? "bg-success-soft text-success" : status === "PARTIAL" ? "bg-info-soft text-info" : "bg-surface-2 text-muted";
  return (
    <Card>
      <CardHeader title="Your day at a glance" description="Gathered automatically from what you recorded." />
      <div className="space-y-5 p-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Tasks done" value={s.tasksDone.length} />
          <StatTile label="Time in focus sessions" value={minutes(s.focusMinutes)} hint={`${s.focusSessions} session${s.focusSessions === 1 ? "" : "s"}`} />
          <StatTile label="Learning" value={minutes(s.learningMinutes)} />
          <StatTile label="Distractions noted" value={s.distractions.reduce((a, d) => a + d.count, 0)} />
        </div>

        {s.plan && (
          <div className="rounded-2xl bg-surface-2 p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Today's plan</p>
            <p className="mt-1">{s.plan.mainOutcome ? <>Main outcome: {s.plan.mainOutcome}</> : "No main outcome was set."}</p>
            <p className="mt-0.5 text-muted">
              Planned focus {minutes(s.plan.plannedFocusMinutes)} · recorded {minutes(s.focusMinutes)}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <div>
            <h3 className="mb-2 text-sm font-semibold">Tasks completed</h3>
            {s.tasksDone.length === 0 ? (
              <p className="text-sm text-muted">None recorded today.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {s.tasksDone.map((t, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-success" />
                    {t}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold">Habits</h3>
            {s.habitsDone.length === 0 ? (
              <p className="text-sm text-muted">No habits logged today.</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {s.habitsDone.map((h, i) => (
                  <li key={i}>
                    <Pill className={cn("normal-case tracking-normal", tone(h.status))}>
                      {h.title} · {label(h.status)}
                    </Pill>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold">Distractions</h3>
            {s.distractions.length === 0 ? (
              <p className="text-sm text-muted">None noted.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {s.distractions.map((d) => (
                  <li key={d.label} className="flex justify-between gap-2">
                    <span>{d.label}</span>
                    <span className="tabular text-muted">{d.count}×</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <Note>Focus minutes are time inside focus sessions, not a measure of attention. Missed days are normal - tomorrow is a fresh start.</Note>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- journal tab

const RANGES = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
];

function JournalTab() {
  const [range, setRange] = useState("30");
  const to = isoDate();
  const from = addDays(to, -(Number(range) - 1));
  const q = useQuery({ queryKey: ["journal", "list", from, to], queryFn: () => http.get<JournalEntry[]>("/journal", { from, to }) });
  const [editing, setEditing] = useState<JournalEntry | "new" | null>(null);
  const [deleting, setDeleting] = useState<JournalEntry | null>(null);

  const del = useAction((id: string) => http.del<void>(`/journal/${id}`), {
    invalidate: [["journal"], ["dashboard"]],
    success: "Entry deleted",
    onSuccess: () => setDeleting(null),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Time range" value={range} onChange={setRange} options={RANGES} />
        <Button variant="accent" size="sm" onClick={() => setEditing("new")}>
          <Plus /> New entry
        </Button>
      </div>
      <Note className="flex items-center gap-1.5">
        <Lock className="size-3.5" /> {PRIVATE_NOTE}
      </Note>

      {q.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 rounded-3xl" />
          <Skeleton className="h-28 rounded-3xl" />
        </div>
      ) : q.isError ? (
        <Card>
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        </Card>
      ) : (q.data ?? []).length === 0 ? (
        <Card>
          <EmptyState
            icon={<BookOpen />}
            title="Your journal is empty for this period"
            description="Write a quick note, or do an evening review - both appear here."
            action={
              <Button variant="accent" onClick={() => setEditing("new")}>
                Write an entry
              </Button>
            }
          />
        </Card>
      ) : (
        <ul className="space-y-3">
          {(q.data ?? []).map((e) => (
            <li key={e.id}>
              <Card className="p-5">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{dateLabel(e.date)}</span>
                  <Pill className={e.kind === "DAILY_REVIEW" ? "bg-accent-soft text-accent-strong" : "bg-surface-2 text-muted"}>
                    {e.kind === "DAILY_REVIEW" ? "Evening review" : "Note"}
                  </Pill>
                  {e.mood && <span className="text-xs text-muted">Mood {MOOD_WORDS[e.mood].toLowerCase()}</span>}
                  {e.energy && <span className="text-xs text-muted">· Energy {ENERGY_WORDS[e.energy].toLowerCase()}</span>}
                  {e.highlightDone && (
                    <span className="text-xs text-muted">
                      · Highlight {e.highlightDone === "YES" ? "done" : e.highlightDone === "PARTLY" ? "partly done" : "not today"}
                    </span>
                  )}
                  <div className="ml-auto flex gap-1">
                    {e.kind === "DAILY_REVIEW" ? (
                      <Button asChild size="sm" variant="ghost">
                        <Link to={`/review/daily/${e.date}`}>
                          <Pencil /> Open
                        </Link>
                      </Button>
                    ) : (
                      <Button size="icon-sm" variant="ghost" aria-label="Edit entry" onClick={() => setEditing(e)}>
                        <Pencil />
                      </Button>
                    )}
                    <Button size="icon-sm" variant="ghost" aria-label="Delete entry" onClick={() => setDeleting(e)}>
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                {e.kind === "DAILY_REVIEW" ? (
                  <dl className="grid gap-2 text-sm sm:grid-cols-2">
                    {QUESTIONS.filter((x) => e[x.key as keyof JournalEntry]).map((x) => (
                      <div key={x.key}>
                        <dt className="text-xs text-muted">{x.label}</dt>
                        <dd className="whitespace-pre-wrap">{e[x.key as keyof JournalEntry] as string}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                {e.body && <Markdown source={e.body} className={cn("text-sm", e.kind === "DAILY_REVIEW" && "mt-3")} />}
              </Card>
            </li>
          ))}
        </ul>
      )}

      <EntryDialog entry={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this entry?"
        description="It will be removed permanently."
        confirmLabel="Delete"
        loading={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </div>
  );
}

function EntryDialog({ entry, onClose }: { entry: JournalEntry | "new" | null; onClose: () => void }) {
  const isNew = entry === "new";
  const [date, setDate] = useState(isoDate());
  const [body, setBody] = useState("");
  const [mood, setMood] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);

  useEffect(() => {
    if (!entry) return;
    if (entry === "new") {
      setDate(isoDate());
      setBody("");
      setMood(null);
      setEnergy(null);
    } else {
      setDate(entry.date);
      setBody(entry.body ?? "");
      setMood(entry.mood);
      setEnergy(entry.energy);
    }
  }, [entry]);

  const save = useAction(
    () => {
      const payload = { date, body: body.trim(), mood, energy };
      return isNew || !entry ? http.post<JournalEntry>("/journal", payload) : http.put<JournalEntry>(`/journal/${entry.id}`, payload);
    },
    { invalidate: [["journal"]], success: "Entry saved", onSuccess: onClose },
  );

  return (
    <Dialog open={!!entry} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>{isNew ? "New journal entry" : "Edit entry"}</DialogTitle>
          <DialogDescription>{PRIVATE_NOTE}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4 overflow-y-auto px-5 pb-5"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field label="Date" htmlFor="je-date" error={fieldError(save.error, "date")}>
            <Input id="je-date" type="date" value={date} max={isoDate()} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Entry" htmlFor="je-body" error={fieldError(save.error, "body")} hint="Markdown works: **bold**, lists, links.">
            <Textarea id="je-body" required maxLength={8000} value={body} onChange={(e) => setBody(e.target.value)} className="min-h-40" />
          </Field>
          <div className="flex flex-wrap gap-6">
            <Scale id="je-mood" label="Mood" value={mood} onChange={setMood} words={MOOD_WORDS} />
            <Scale id="je-energy" label="Energy" value={energy} onChange={setEnergy} words={ENERGY_WORDS} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={save.isPending} disabled={!body.trim()}>
              Save
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
