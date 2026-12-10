import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, ShieldCheck } from "lucide-react";
import { ApiError, errorMessage, http } from "@/lib/api";
import type { GoalList, HabitDetail, HabitKind } from "@/lib/types";
import { WEEKDAYS, dateLabel, daysFromMask, minuteToTime, timeToMinute } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Card, ErrorState, PageHeader, Segmented, Select, Skeleton, Switch } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note } from "@/components/layout/Shared";
import { fetchHabits, ifThenSentence, intentionSentence } from "./habitUi";

type Schedule = "DAILY" | "SPECIFIC_DAYS" | "WEEKLY_TIMES";

interface FormState {
  kind: HabitKind;
  title: string;
  identityStatement: string;
  cue: string;
  location: string;
  pairWith: string;
  obstacle: string;
  stackAfterHabitId: string;
  currentBehavior: string;
  desiredBehavior: string;
  motivation: string;
  environment: string;
  minimumAction: string;
  fullAction: string;
  reward: string;
  recoveryPlan: string;
  difficulty: number;
  schedule: Schedule;
  daysMask: number;
  timesPerWeek: number;
  targetMinutes: string;
  preferredTime: string;
  reminderEnabled: boolean;
  goalId: string;
  startDate: string;
}

const EMPTY: FormState = {
  kind: "BUILD",
  title: "",
  identityStatement: "",
  cue: "",
  location: "",
  pairWith: "",
  obstacle: "",
  stackAfterHabitId: "",
  currentBehavior: "",
  desiredBehavior: "",
  motivation: "",
  environment: "",
  minimumAction: "",
  fullAction: "",
  reward: "",
  recoveryPlan: "",
  difficulty: 2,
  schedule: "DAILY",
  daysMask: 31,
  timesPerWeek: 3,
  targetMinutes: "",
  preferredTime: "",
  reminderEnabled: false,
  goalId: "",
  startDate: "",
};

const STEPS = [
  { title: "What and who", fields: ["kind", "title", "identityStatement"] },
  { title: "When it happens", fields: ["cue", "location", "pairWith", "stackAfterHabitId", "currentBehavior", "desiredBehavior", "preferredMinute", "reminderEnabled"] },
  { title: "Make it easy", fields: ["minimumAction", "fullAction", "environment", "reward", "difficulty"] },
  { title: "Rhythm", fields: ["schedule", "daysMask", "timesPerWeek", "targetMinutes", "startDate", "goalId", "categoryId"] },
  { title: "Why and recovery", fields: ["motivation", "obstacle", "recoveryPlan"] },
];

const DIFFICULTY = ["Very easy", "Easy", "Moderate", "Hard", "Very hard"];

function fromHabit(h: HabitDetail): FormState {
  return {
    kind: h.kind,
    title: h.title,
    identityStatement: h.identityStatement ?? "",
    cue: h.cue ?? "",
    location: h.location ?? "",
    pairWith: h.pairWith ?? "",
    obstacle: h.obstacle ?? "",
    stackAfterHabitId: h.stackAfterHabitId ?? "",
    currentBehavior: h.currentBehavior ?? "",
    desiredBehavior: h.desiredBehavior ?? "",
    motivation: h.motivation ?? "",
    environment: h.environment ?? "",
    minimumAction: h.minimumAction ?? "",
    fullAction: h.fullAction ?? "",
    reward: h.reward ?? "",
    recoveryPlan: h.recoveryPlan ?? "",
    difficulty: h.difficulty,
    schedule: h.schedule,
    daysMask: h.schedule === "SPECIFIC_DAYS" ? h.daysMask : 31,
    timesPerWeek: h.timesPerWeek ?? 3,
    targetMinutes: h.targetMinutes ? String(h.targetMinutes) : "",
    preferredTime: minuteToTime(h.preferredMinute),
    reminderEnabled: h.reminderEnabled,
    goalId: h.goalId ?? "",
    startDate: h.startDate ?? "",
  };
}

export default function HabitForm() {
  const { id } = useParams();
  const editing = !!id;
  const nav = useNavigate();
  const qc = useQueryClient();
  const [f, setF] = useState<FormState>(EMPTY);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<HabitDetail | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [quick, setQuick] = useState(!id);

  const existing = useQuery({ queryKey: ["habit", id], queryFn: () => http.get<HabitDetail>(`/habits/${id}`), enabled: editing });
  const habits = useQuery({ queryKey: ["habits"], queryFn: fetchHabits });
  const goals = useQuery({ queryKey: ["goals"], queryFn: () => http.get<GoalList>("/goals") });

  useEffect(() => {
    if (editing && existing.data && !loaded) {
      setF(fromHabit(existing.data));
      setLoaded(true);
    }
  }, [editing, existing.data, loaded]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrors((e) => {
      if (!e[k as string]) return e;
      const n = { ...e };
      delete n[k as string];
      return n;
    });
  };

  if (editing && existing.isLoading) return <Skeleton className="h-96" />;
  if (editing && (existing.isError || !existing.data)) return <ErrorState onRetry={() => existing.refetch()} />;

  const reduce = f.kind === "REDUCE";
  const anchors = (habits.data?.habits ?? []).filter((h) => h.id !== id && h.status !== "ARCHIVED");
  const goalOptions = (goals.data?.goals ?? []).filter((g) => g.status === "ACTIVE" || g.id === f.goalId);

  function localCheck(s: number): Record<string, string> {
    const e: Record<string, string> = {};
    if (s === 0 && !f.title.trim()) e.title = "Give your habit a short name.";
    if (s === 3 && f.schedule === "SPECIFIC_DAYS" && f.daysMask === 0) e.daysMask = "Pick at least one day.";
    if (s === 3 && f.targetMinutes && (Number(f.targetMinutes) < 1 || Number(f.targetMinutes) > 1440)) e.targetMinutes = "Use 1 to 1440 minutes.";
    return e;
  }

  function next() {
    const e = localCheck(step);
    if (Object.keys(e).length) {
      setErrors(e);
      return;
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

  async function save() {
    for (let s = 0; s < STEPS.length; s++) {
      const e = localCheck(s);
      if (Object.keys(e).length) {
        setErrors(e);
        setStep(s);
        return;
      }
    }
    const body = {
      kind: f.kind,
      title: f.title.trim(),
      identityStatement: f.identityStatement,
      cue: f.cue,
      location: f.location,
      pairWith: reduce ? null : f.pairWith,
      obstacle: f.obstacle,
      stackAfterHabitId: f.stackAfterHabitId || null,
      currentBehavior: reduce ? f.currentBehavior : null,
      desiredBehavior: reduce ? f.desiredBehavior : null,
      motivation: f.motivation,
      environment: f.environment,
      minimumAction: f.minimumAction,
      fullAction: f.fullAction,
      reward: f.reward,
      recoveryPlan: f.recoveryPlan,
      difficulty: f.difficulty,
      schedule: f.schedule,
      daysMask: f.schedule === "SPECIFIC_DAYS" ? f.daysMask : 127,
      timesPerWeek: f.schedule === "WEEKLY_TIMES" ? f.timesPerWeek : null,
      targetMinutes: f.targetMinutes ? Math.round(Number(f.targetMinutes)) : null,
      preferredMinute: f.preferredTime ? timeToMinute(f.preferredTime) : null,
      reminderEnabled: f.reminderEnabled && !!f.preferredTime,
      goalId: f.goalId || null,
      categoryId: existing.data?.categoryId ?? null,
      startDate: f.startDate || null,
    };
    setSaving(true);
    try {
      const d = editing ? await http.put<HabitDetail>(`/habits/${id}`, body) : await http.post<HabitDetail>("/habits", body);
      qc.setQueryData(["habit", d.id], d);
      void qc.invalidateQueries({ queryKey: ["habits"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(editing ? "Habit updated" : "Habit created");
      if (!editing && d.kind === "REDUCE") setCreated(d);
      else nav(`/habits/${d.id}`);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) {
        setErrors(err.fields);
        const first = STEPS.findIndex((s) => s.fields.some((k) => k in err.fields));
        if (first >= 0) setStep(first);
      }
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const err = (k: string) => errors[k];
  const last = step === STEPS.length - 1;

  if (quick && !editing) {
    return (
      <QuickHabit
        f={f}
        set={set}
        errors={errors}
        saving={saving}
        onSave={() => {
          if (!f.title.trim()) {
            setErrors({ title: "What will you do? A short name is enough." });
            return;
          }
          void save();
        }}
        onFull={() => setQuick(false)}
      />
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        eyebrow={editing ? "Edit habit" : "New habit"}
        title={editing ? f.title || "Edit habit" : "Design a habit"}
        description="A few guided steps. Only the name is required - everything else makes the habit easier to keep."
        actions={
          <Button asChild variant="ghost">
            <Link to={editing ? `/habits/${id}` : "/habits"}>Cancel</Link>
          </Button>
        }
      />

      <ol className="flex flex-wrap gap-2" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <button
              type="button"
              onClick={() => (i <= step || editing ? setStep(i) : next())}
              aria-current={i === step ? "step" : undefined}
              className={cn(
                "cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                i === step ? "bg-accent text-accent-fg" : i < step ? "bg-accent-soft text-accent-strong" : "bg-surface-2 text-muted",
                STEPS[i]!.fields.some((k) => errors[k]) && "ring-2 ring-danger",
              )}
            >
              {i + 1}. {s.title}
            </button>
          </li>
        ))}
      </ol>

      <Card className="space-y-5 p-5">
        {step === 0 && (
          <>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">What kind of change?</p>
              <Segmented
                label="Habit kind"
                value={f.kind}
                onChange={(v) => set("kind", v)}
                options={[
                  { value: "BUILD", label: "Build a habit" },
                  { value: "REDUCE", label: "Reduce a habit" },
                ]}
              />
              <p className="text-[13px] text-muted">
                {reduce ? "For something you want to do less of - like late-night scrolling. Slips are recorded without judgement." : "For something you want to do more often."}
              </p>
            </div>
            <Field label="Name" htmlFor="h-title" error={err("title")} hint={reduce ? "e.g. Late-night phone use" : "Keep it concrete: \"Read 10 pages\", not \"Read more\"."}>
              <Input id="h-title" maxLength={120} value={f.title} onChange={(e) => set("title", e.target.value)} aria-invalid={!!err("title")} autoFocus />
            </Field>
            <Field
              label="Who you're becoming (optional)"
              htmlFor="h-id"
              error={err("identityStatement")}
              hint="Each repetition is a small vote for the person you want to be. Finishing this sentence keeps the reason personal."
            >
              <Input id="h-id" maxLength={200} placeholder="I am someone who..." value={f.identityStatement} onChange={(e) => set("identityStatement", e.target.value)} />
            </Field>
          </>
        )}

        {step === 1 && (
          <>
            {reduce && (
              <>
                <Field label="What happens now" htmlFor="h-cur" error={err("currentBehavior")} hint="Describe it plainly, the way a friend would - no judgement.">
                  <Textarea id="h-cur" maxLength={300} className="min-h-20" value={f.currentBehavior} onChange={(e) => set("currentBehavior", e.target.value)} />
                </Field>
                <Field label="What you'd like instead" htmlFor="h-des" error={err("desiredBehavior")} hint="Replacing works better than just stopping.">
                  <Textarea id="h-des" maxLength={300} className="min-h-20" value={f.desiredBehavior} onChange={(e) => set("desiredBehavior", e.target.value)} />
                </Field>
              </>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[3fr_2fr]">
              <Field
                label={reduce ? "When does it usually happen?" : "When - after I..."}
                htmlFor="h-cue"
                error={err("cue")}
                hint={
                  reduce
                    ? "Knowing the moment it starts is the first step to changing it."
                    : "Tie it to something you already do every day, e.g. \"pour my morning coffee\"."
                }
              >
                <Input id="h-cue" maxLength={200} placeholder={reduce ? "e.g. After 22:30" : "e.g. pour my morning coffee"} value={f.cue} onChange={(e) => set("cue", e.target.value)} />
              </Field>
              <Field
                label={reduce ? "Where? (optional)" : "Where?"}
                htmlFor="h-loc"
                error={err("location")}
                hint={reduce ? "e.g. in bed, on the sofa" : "e.g. the kitchen table"}
              >
                <Input id="h-loc" maxLength={120} placeholder={reduce ? "in bed" : "at the kitchen table"} value={f.location} onChange={(e) => set("location", e.target.value)} />
              </Field>
            </div>
            {!reduce && (
              <div className="rounded-2xl bg-accent-soft px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-accent-strong">Your plan in one sentence</p>
                <p className="mt-1 text-[15px] font-medium text-fg">{intentionSentence(f.cue, f.title, f.location)}</p>
                <p className="mt-1 text-[13px] text-muted">Deciding the when and where in advance makes it far more likely you'll actually start.</p>
              </div>
            )}
            {!reduce && (
              <Field
                label="Pair it with something you enjoy (optional)"
                htmlFor="h-pair"
                error={err("pairWith")}
                hint="Only let yourself have a treat while doing the habit - a favourite podcast only on walks, good coffee only while you study. The habit borrows some of the treat's appeal."
              >
                <Input id="h-pair" maxLength={200} placeholder="e.g. my favourite podcast" value={f.pairWith} onChange={(e) => set("pairWith", e.target.value)} />
              </Field>
            )}
            {!reduce && (
              <Field label="Or stack it after another habit" htmlFor="h-stack" error={err("stackAfterHabitId")} hint="It will appear right after that habit in your Today list.">
                <Select id="h-stack" value={f.stackAfterHabitId} onChange={(e) => set("stackAfterHabitId", e.target.value)}>
                  <option value="">No anchor habit</option>
                  {anchors.map((h) => (
                    <option key={h.id} value={h.id}>
                      After: {h.title}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Preferred time (optional)" htmlFor="h-time" error={err("preferredMinute")}>
                <Input id="h-time" type="time" value={f.preferredTime} onChange={(e) => set("preferredTime", e.target.value)} />
              </Field>
              <div className="space-y-1.5">
                <p className="text-sm font-medium">Reminder</p>
                <label className="flex h-11 items-center gap-3 text-sm">
                  <Switch
                    checked={f.reminderEnabled && !!f.preferredTime}
                    disabled={!f.preferredTime}
                    onCheckedChange={(v) => set("reminderEnabled", v)}
                    aria-label="Remind me at the preferred time"
                  />
                  {f.preferredTime ? "Remind me at this time" : "Set a time first"}
                </label>
              </div>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <Field
              label={reduce ? "Smallest step in the right direction" : "Small version (about two minutes)"}
              htmlFor="h-min"
              error={err("minimumAction")}
              hint={
                reduce
                  ? "e.g. Put the phone on the charger outside the bedroom. Optional, but tiny steps are easy to repeat."
                  : "Optional, but it really helps: on low-energy days this still counts and keeps the habit alive. e.g. \"Read one page\"."
              }
            >
              <Input id="h-min" maxLength={200} value={f.minimumAction} onChange={(e) => set("minimumAction", e.target.value)} />
            </Field>
            {!reduce && (
              <Field label="Full version" htmlFor="h-full" error={err("fullAction")} hint="What a good day looks like.">
                <Input id="h-full" maxLength={200} value={f.fullAction} onChange={(e) => set("fullAction", e.target.value)} />
              </Field>
            )}
            <Field
              label={reduce ? "Make it harder (environment)" : "Make it obvious and easy (environment)"}
              htmlFor="h-env"
              error={err("environment")}
              hint={
                reduce
                  ? "Add friction: log out, move the app off the home screen, keep the device in another room."
                  : "Set things up in advance: book on the pillow, shoes by the door, laptop open on the right file."
              }
            >
              <Textarea id="h-env" maxLength={500} className="min-h-20" value={f.environment} onChange={(e) => set("environment", e.target.value)} />
            </Field>
            <Field label="Small reward (optional)" htmlFor="h-rew" error={err("reward")} hint="Something pleasant right after helps your brain want to repeat it.">
              <Input id="h-rew" maxLength={200} value={f.reward} onChange={(e) => set("reward", e.target.value)} />
            </Field>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">How hard does this feel right now?</p>
              <Segmented
                label="Difficulty"
                size="sm"
                value={String(f.difficulty)}
                onChange={(v) => set("difficulty", Number(v))}
                options={DIFFICULTY.map((l, i) => ({ value: String(i + 1), label: l }))}
              />
              <p className="text-[13px] text-muted">If it feels hard, make the small version smaller. Easy enough to do on a bad day is the goal.</p>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">How often?</p>
              <Segmented
                label="Schedule"
                value={f.schedule}
                onChange={(v) => set("schedule", v)}
                options={[
                  { value: "DAILY", label: "Every day" },
                  { value: "SPECIFIC_DAYS", label: "Specific days" },
                  { value: "WEEKLY_TIMES", label: "Times per week" },
                ]}
              />
            </div>
            {f.schedule === "SPECIFIC_DAYS" && (
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Days">
                  {WEEKDAYS.map((d, i) => {
                    const on = (f.daysMask & (1 << i)) !== 0;
                    return (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={on}
                        onClick={() => set("daysMask", f.daysMask ^ (1 << i))}
                        className={cn(
                          "h-10 w-12 cursor-pointer rounded-xl text-sm font-semibold transition-colors",
                          on ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted hover:text-fg",
                        )}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
                {err("daysMask") ? (
                  <p role="alert" className="text-[13px] text-danger">
                    {err("daysMask")}
                  </p>
                ) : (
                  <p className="text-[13px] text-muted">{f.daysMask ? daysFromMask(f.daysMask) : "No days selected"}</p>
                )}
              </div>
            )}
            {f.schedule === "WEEKLY_TIMES" && (
              <Field label="Times per week" htmlFor="h-tpw" error={err("timesPerWeek")} hint="Any days you like - flexible rhythms suit habits like exercise.">
                <Select id="h-tpw" value={f.timesPerWeek} onChange={(e) => set("timesPerWeek", Number(e.target.value))}>
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "time" : "times"}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={reduce ? "Daily limit in minutes (optional)" : "Target minutes (optional)"} htmlFor="h-tm" error={err("targetMinutes")}>
                <Input id="h-tm" type="number" min={1} max={1440} inputMode="numeric" value={f.targetMinutes} onChange={(e) => set("targetMinutes", e.target.value)} />
              </Field>
              <Field label="Start date" htmlFor="h-start" error={err("startDate")} hint={f.startDate ? dateLabel(f.startDate) : "Defaults to today."}>
                <Input id="h-start" type="date" value={f.startDate} onChange={(e) => set("startDate", e.target.value)} />
              </Field>
            </div>
            <Field label="Supports a goal (optional)" htmlFor="h-goal" error={err("goalId")} hint="Linking shows how small daily actions feed a bigger outcome.">
              <Select id="h-goal" value={f.goalId} onChange={(e) => set("goalId", e.target.value)}>
                <option value="">No goal</option>
                {goalOptions.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        )}

        {step === 4 && (
          <>
            <Field label="Why it matters to you" htmlFor="h-why" error={err("motivation")} hint="On a low day, reading your own reason helps more than any reminder.">
              <Textarea id="h-why" maxLength={500} className="min-h-20" value={f.motivation} onChange={(e) => set("motivation", e.target.value)} />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                label="Most likely obstacle"
                htmlFor="h-obs"
                error={err("obstacle")}
                hint="Picture the thing most likely to get in the way. Naming it now lets you plan around it."
              >
                <Textarea
                  id="h-obs"
                  maxLength={300}
                  className="min-h-20"
                  placeholder={reduce ? "e.g. I feel stressed after work" : "e.g. I get home late and tired"}
                  value={f.obstacle}
                  onChange={(e) => set("obstacle", e.target.value)}
                />
              </Field>
              <Field
                label="Then I will... (recovery plan)"
                htmlFor="h-rec"
                error={err("recoveryPlan")}
                hint="Missed days happen to everyone. Deciding your next move now keeps one missed day from becoming two."
              >
                <Textarea
                  id="h-rec"
                  maxLength={500}
                  className="min-h-20"
                  placeholder={reduce ? "e.g. go for a 5-minute walk instead" : "e.g. do the small version before bed"}
                  value={f.recoveryPlan}
                  onChange={(e) => set("recoveryPlan", e.target.value)}
                />
              </Field>
            </div>
            {(f.obstacle.trim() || f.recoveryPlan.trim()) && (
              <p className="rounded-2xl bg-accent-soft px-4 py-3 text-[15px] font-medium text-fg">{ifThenSentence(f.obstacle, f.recoveryPlan)}</p>
            )}
            <div className="rounded-2xl bg-surface-2 p-4 text-sm">
              <p className="font-semibold">{f.title || "Untitled habit"}</p>
              {!reduce && <p className="mt-1">{intentionSentence(f.cue, f.title, f.location)}</p>}
              <p className="mt-1 text-muted">
                {reduce && f.cue ? `${f.cue} - ` : ""}
                {f.minimumAction || f.fullAction || (reduce ? f.desiredBehavior : "") || "no action described yet"}
                {!reduce && f.pairWith ? ` - with ${f.pairWith}` : ""}
              </p>
              <p className="mt-1 text-xs text-muted">
                {f.schedule === "DAILY" ? "Every day" : f.schedule === "WEEKLY_TIMES" ? `${f.timesPerWeek}x per week` : daysFromMask(f.daysMask)}
                {f.preferredTime ? ` at ${f.preferredTime}` : ""}
              </p>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <Button variant="ghost" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
            <ArrowLeft aria-hidden /> Back
          </Button>
          <div className="flex flex-wrap gap-2">
            {editing && !last && (
              <Button variant="outline" loading={saving} onClick={save}>
                Save changes
              </Button>
            )}
            {last ? (
              <Button variant="accent" loading={saving} onClick={save}>
                <Check aria-hidden /> {editing ? "Save changes" : "Create habit"}
              </Button>
            ) : (
              <Button variant="accent" onClick={next}>
                Next <ArrowRight aria-hidden />
              </Button>
            )}
          </div>
        </div>
      </Card>
      <Note>Start smaller than you think. You can always make a habit bigger once it feels automatic.</Note>

      <Dialog open={!!created} onOpenChange={(o) => !o && created && nav(`/habits/${created.id}`)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Habit created</DialogTitle>
            <DialogDescription>
              Reducing a habit goes better with a plan: notice triggers, understand what it gives you, add friction and practise a replacement.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-2 px-5 pb-5 pt-2">
            <Button variant="ghost" onClick={() => created && nav(`/habits/${created.id}`)}>
              Not now
            </Button>
            <Button variant="accent" onClick={() => created && nav(`/behavior/new?habit=${created.id}`)}>
              <ShieldCheck aria-hidden /> Create a behaviour plan
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------- quick create (one sentence)

const TEMPLATES: { label: string; title: string; tiny: string; cue: string; time: string }[] = [
  { label: "Read", title: "Read 10 pages", tiny: "Read one page", cue: "finish dinner", time: "20:30" },
  { label: "Exercise", title: "Do a 20-minute workout", tiny: "Put on my workout clothes", cue: "wake up", time: "07:00" },
  { label: "Learn to code", title: "Practise coding for 30 minutes", tiny: "Open the editor and write one line", cue: "get home", time: "18:00" },
  { label: "Meditate", title: "Meditate for 10 minutes", tiny: "Take three slow breaths", cue: "pour my morning tea", time: "07:30" },
  { label: "Journal", title: "Write in my journal", tiny: "Write one sentence", cue: "get into bed", time: "22:30" },
  { label: "Drink water", title: "Drink a glass of water", tiny: "Fill my water bottle", cue: "wake up", time: "06:45" },
];

const TIMES = [
  { label: "Morning", value: "07:00" },
  { label: "Afternoon", value: "13:00" },
  { label: "Evening", value: "20:00" },
  { label: "Any time", value: "" },
];

/**
 * The whole habit in one sentence: "After I [cue], I will [habit]" plus a two-minute version (Atomic Habits ch. 5
 * and 13). Everything else is optional and lives in the detailed designer.
 */
function QuickHabit({
  f,
  set,
  errors,
  saving,
  onSave,
  onFull,
}: {
  f: FormState;
  set: <K extends keyof FormState>(k: K, v: FormState[K]) => void;
  errors: Record<string, string>;
  saving: boolean;
  onSave: () => void;
  onFull: () => void;
}) {
  const bucket = (t: string) => (!t ? "" : t < "12:00" ? "07:00" : t < "17:00" ? "13:00" : "20:00");
  const use = (t: (typeof TEMPLATES)[number]) => {
    set("title", t.title);
    set("minimumAction", t.tiny);
    set("cue", t.cue);
    set("preferredTime", t.time);
  };
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        eyebrow="New habit"
        title="Start small. Really small."
        description="A habit you can do on your worst day beats a perfect plan you skip. Fill in one sentence - you can add details later."
        actions={
          <Button asChild variant="ghost">
            <Link to="/habits">Cancel</Link>
          </Button>
        }
      />

      <div className="space-y-2">
        <p className="text-sm font-medium">Start from an idea</p>
        <div className="flex flex-wrap gap-2">
          {TEMPLATES.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => use(t)}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1.5 text-sm transition-colors",
                f.title === t.title ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <Card className="space-y-6 p-5 sm:p-6">
        <div className="space-y-3">
          <p className="font-display text-xl">Your habit, in one sentence</p>
          <div className="space-y-4">
            <Field label="After I…" htmlFor="q-cue" error={errors.cue} hint="Something you already do every day - it becomes the reminder.">
              <Input id="q-cue" maxLength={200} placeholder="pour my morning tea" value={f.cue} onChange={(e) => set("cue", e.target.value)} />
            </Field>
            <Field label="I will…" htmlFor="q-title" error={errors.title}>
              <Input id="q-title" maxLength={120} placeholder="read 10 pages" value={f.title} onChange={(e) => set("title", e.target.value)} aria-invalid={!!errors.title} autoFocus />
            </Field>
          </div>
        </div>

        <Field
          label="Tiny version - two minutes or less"
          htmlFor="q-tiny"
          error={errors.minimumAction}
          hint='For busy or low-energy days. It still counts. e.g. "Read one page".'
        >
          <Input id="q-tiny" maxLength={200} value={f.minimumAction} onChange={(e) => set("minimumAction", e.target.value)} />
        </Field>

        <div className="space-y-2">
          <p className="text-sm font-medium">When in the day?</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="When in the day">
            {TIMES.map((t) => {
              const on = bucket(f.preferredTime) === t.value;
              return (
                <button
                  key={t.label}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => set("preferredTime", t.value)}
                  className={cn(
                    "cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                    on ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2",
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        <Field label="I'm becoming someone who… (optional)" htmlFor="q-id" hint="Every time you do it is a small vote for this person.">
          <Input id="q-id" maxLength={200} placeholder="reads every day" value={f.identityStatement} onChange={(e) => set("identityStatement", e.target.value)} />
        </Field>

        {f.title.trim() && (
          <p className="rounded-2xl bg-accent-soft px-4 py-3 text-sm text-accent-strong">
            {intentionSentence(f.cue, f.title, null)}
            {f.minimumAction.trim() && ` On a hard day: ${f.minimumAction.trim().replace(/[.\s]+$/, "")}.`}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-5">
          <Button variant="accent" size="lg" loading={saving} onClick={onSave}>
            <Check /> Create habit
          </Button>
          <Button variant="ghost" onClick={onFull}>
            Design in detail <ArrowRight />
          </Button>
        </div>
      </Card>
      <Note>
        Daily by default. Want to do less of something instead (like late-night scrolling)?{" "}
        <Link to="/behavior/new" className="font-medium text-accent-strong hover:underline">
          Make a plan to break a habit
        </Link>
        .
      </Note>
    </div>
  );
}