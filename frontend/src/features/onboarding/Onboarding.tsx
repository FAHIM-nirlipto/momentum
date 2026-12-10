import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, ChevronRight, GraduationCap } from "lucide-react";
import { ApiError, errorMessage, http } from "@/lib/api";
import type { GoalCategory, Me, SkillTrack } from "@/lib/types";
import { minuteToTime, minutes as fmtMinutes, timeToMinute } from "@/lib/format";
import { useAuth } from "@/stores/auth";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { EmptyState, ErrorState, Segmented, Select, Skeleton } from "@/components/ui/misc";
import { Logo, Note } from "@/components/layout/Shared";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------- local types (mirror OnboardingDtos.OnboardingRequest)

type FocusArea = "FOCUS" | "HABITS" | "PURPOSE" | "TIME" | "SKILLS";
type CoachingStyle = "GENTLE" | "DIRECT" | "ANALYTICAL";

interface OnboardingRequest {
  focusAreas: FocusArea[];
  mainGoal: string | null;
  goalWhy: string | null;
  goalCategory: GoalCategory | null;
  struggles: string[];
  distractions: string[];
  habitToBuild: string | null;
  habitCue: string | null;
  habitMinimum: string | null;
  habitToReduce: string | null;
  skillTrack: string | null;
  skillLevel: number | null;
  dailyGrowthMinutes: number;
  wakeMinute: number;
  sleepMinute: number;
  workStartMinute: number;
  workEndMinute: number;
  coachingStyle: CoachingStyle;
  timezone: string | null;
}

interface OnboardingResult {
  created: Record<string, string>;
  firstSteps: { title: string; detail: string; link: string }[];
  note: string;
}

// ---------------------------------------------------------------- options

const AREAS: { value: FocusArea; label: string; hint: string }[] = [
  { value: "FOCUS", label: "Deep focus", hint: "Concentrate on one thing at a time" },
  { value: "HABITS", label: "Habits", hint: "Build good ones, ease off others" },
  { value: "PURPOSE", label: "Purpose & goals", hint: "Know what matters and why" },
  { value: "TIME", label: "Time awareness", hint: "See where the day goes" },
  { value: "SKILLS", label: "Learning a skill", hint: "Practice, not just watching" },
];

const CATEGORIES: GoalCategory[] = ["CAREER", "LEARNING", "HEALTH", "RELATIONSHIPS", "FINANCE", "SPIRITUAL", "PERSONAL", "OTHER"];

const STRUGGLES: { value: string; label: string }[] = [
  { value: "SHORT_ATTENTION", label: "Short attention span" },
  { value: "PROCRASTINATION", label: "Putting things off" },
  { value: "PHONE", label: "Reaching for my phone" },
  { value: "NO_DIRECTION", label: "Not sure what to focus on" },
  { value: "INCONSISTENT", label: "Starting strong, then stopping" },
  { value: "TIRED", label: "Low energy" },
  { value: "OVERWHELMED", label: "Too much at once" },
  { value: "PASSIVE_LEARNING", label: "Watching instead of practising" },
];

const DISTRACTIONS: { value: string; label: string }[] = [
  { value: "SOCIAL_MEDIA", label: "Social media" },
  { value: "VIDEO", label: "Videos" },
  { value: "MESSAGING", label: "Messages & chat" },
  { value: "BROWSING", label: "Aimless browsing" },
  { value: "ENTERTAINMENT", label: "Games & shows" },
  { value: "NOTIFICATION", label: "Notifications" },
  { value: "PEOPLE", label: "People around me" },
  { value: "THOUGHT", label: "Wandering thoughts" },
  { value: "FATIGUE", label: "Tiredness" },
  { value: "BOREDOM", label: "Boredom" },
];

const LEVELS = [
  { value: 0, label: "New to it", hint: "Never really tried" },
  { value: 1, label: "Basics", hint: "Know a few things" },
  { value: 2, label: "Practising", hint: "Can build small things" },
  { value: 3, label: "Comfortable", hint: "Use it with confidence" },
];

const STYLES: { value: CoachingStyle; label: string; example: string }[] = [
  { value: "GENTLE", label: "Gentle", example: "\"You showed up twice this week - that counts. Want to try a short session tomorrow morning?\"" },
  { value: "DIRECT", label: "Direct", example: "\"The report is still open. Block 25 minutes at 9:00 and start with the first paragraph.\"" },
  { value: "ANALYTICAL", label: "Analytical", example: "\"Your sessions finish more often before noon. Consider moving deep work to the morning.\"" },
];

function browserZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

const blank = (s: string) => (s.trim() ? s.trim() : null);

// ---------------------------------------------------------------- small UI helpers

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        selected ? "border-accent bg-accent-soft text-accent-strong" : "border-border bg-surface text-fg hover:bg-surface-2",
      )}
    >
      {selected && <Check className="size-3.5" aria-hidden />}
      {children}
    </button>
  );
}

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function StepTitle({ title, subtitle, optional }: { title: string; subtitle?: ReactNode; optional?: boolean }) {
  return (
    <div className="mb-6">
      {optional && <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-muted">Optional</p>}
      <h1 className="font-display text-2xl font-semibold leading-tight sm:text-3xl">{title}</h1>
      {subtitle && <p className="mt-2 text-[15px] text-muted">{subtitle}</p>}
    </div>
  );
}

function TimeField({ id, label, value, onChange, error }: { id: string; label: string; value: number; onChange: (m: number) => void; error?: string }) {
  return (
    <Field label={label} htmlFor={id} error={error}>
      <Input id={id} type="time" value={minuteToTime(value)} onChange={(e) => e.target.value && onChange(timeToMinute(e.target.value))} required />
    </Field>
  );
}

// ---------------------------------------------------------------- screen

const STEPS = ["areas", "goal", "obstacles", "habits", "skill", "routine"] as const;
const OPTIONAL = new Set<(typeof STEPS)[number]>(["goal", "habits", "skill"]);

export default function Onboarding() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const setUser = useAuth((s) => s.setUser);
  const user = useAuth((s) => s.user);
  const reduce = useReducedMotion();

  const [step, setStep] = useState(0);
  const [result, setResult] = useState<OnboardingResult | null>(null);

  const [areas, setAreas] = useState<FocusArea[]>([]);
  const [goal, setGoal] = useState({ title: "", category: "PERSONAL" as GoalCategory, why: "" });
  const [struggles, setStruggles] = useState<string[]>([]);
  const [distractions, setDistractions] = useState<string[]>([]);
  const [habit, setHabit] = useState({ build: "", cue: "", minimum: "", reduce: "" });
  const [skill, setSkill] = useState<{ track: string | null; level: number }>({ track: null, level: 0 });
  const [routine, setRoutine] = useState({
    wake: 420,
    sleep: 1380,
    workStart: 540,
    workEnd: 1020,
    growth: 30,
    style: "GENTLE" as CoachingStyle,
  });
  const timezone = useMemo(browserZone, []);

  const tracks = useQuery({
    queryKey: ["academy", "tracks"],
    queryFn: () => http.get<SkillTrack[]>("/academy/tracks"),
    enabled: STEPS[step] === "skill",
  });

  const refreshMe = async () => {
    try {
      const me = await http.get<Me>("/auth/me");
      setUser(me);
    } catch {
      // fall back to a local flag so the route guard lets the user in
      if (user) setUser({ ...user, onboarded: true });
    }
    qc.invalidateQueries();
  };

  const submit = useMutation({
    mutationFn: (body: OnboardingRequest) => http.post<OnboardingResult>("/onboarding", body),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const fields = submit.error instanceof ApiError ? submit.error.fields : {};

  const fullRequest = (): OnboardingRequest => ({
    focusAreas: areas.length ? areas : ["FOCUS"],
    mainGoal: blank(goal.title),
    goalWhy: blank(goal.title) ? blank(goal.why) : null,
    goalCategory: blank(goal.title) ? goal.category : null,
    struggles,
    distractions,
    habitToBuild: blank(habit.build),
    habitCue: blank(habit.build) && blank(habit.cue) ? `After I ${habit.cue.trim().replace(/^after i\s+/i, "")}` : null,
    habitMinimum: blank(habit.build) ? blank(habit.minimum) : null,
    habitToReduce: blank(habit.reduce),
    skillTrack: skill.track,
    skillLevel: skill.track ? skill.level : null,
    dailyGrowthMinutes: routine.growth,
    wakeMinute: routine.wake,
    sleepMinute: routine.sleep,
    workStartMinute: routine.workStart,
    workEndMinute: routine.workEnd,
    coachingStyle: routine.style,
    timezone,
  });

  const finish = () =>
    submit.mutate(fullRequest(), {
      onSuccess: async (r) => {
        await refreshMe();
        setResult(r);
        window.scrollTo({ top: 0 });
      },
    });

  const skipAll = () =>
    submit.mutate(
      {
        focusAreas: ["FOCUS"],
        mainGoal: null, goalWhy: null, goalCategory: null,
        struggles: [], distractions: [],
        habitToBuild: null, habitCue: null, habitMinimum: null, habitToReduce: null,
        skillTrack: null, skillLevel: null,
        dailyGrowthMinutes: 30, wakeMinute: 420, sleepMinute: 1380, workStartMinute: 540, workEndMinute: 1020,
        coachingStyle: "GENTLE",
        timezone,
      },
      {
        onSuccess: async () => {
          await refreshMe();
          toast.success("You're all set. You can fine-tune everything in Settings.");
          navigate("/today", { replace: true });
        },
      },
    );

  const current = STEPS[step];
  const canNext = current !== "areas" || areas.length > 0;
  const last = step === STEPS.length - 1;
  const next = () => {
    if (!canNext) return;
    if (last) finish();
    else {
      setStep(step + 1);
      window.scrollTo({ top: 0 });
    }
  };
  const back = () => setStep(Math.max(0, step - 1));
  const skipStep = () => {
    if (current === "goal") setGoal({ title: "", category: "PERSONAL", why: "" });
    if (current === "habits") setHabit({ build: "", cue: "", minimum: "", reduce: "" });
    if (current === "skill") setSkill({ track: null, level: 0 });
    setStep(step + 1);
    window.scrollTo({ top: 0 });
  };

  // ---------------------------------------------------------------- the starting plan

  if (result) {
    return (
      <div className="min-h-dvh bg-bg">
        <div className="mx-auto w-full max-w-xl px-4 py-10">
          <Logo className="mb-10" to="/today" />
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-accent-strong">You're set up</p>
          <h1 className="font-display text-3xl font-semibold leading-tight">Your starting plan</h1>
          <p className="mt-2 text-[15px] text-muted">A few small first steps based on your answers. Do one today - that's plenty.</p>
          <ol className="mt-8 space-y-3">
            {result.firstSteps.map((s, i) => (
              <li key={s.title}>
                <Link
                  to={s.link}
                  className="group flex items-start gap-4 rounded-3xl border border-border bg-surface p-5 transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-strong tabular">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{s.title}</span>
                    <span className="mt-0.5 block text-sm text-muted">{s.detail}</span>
                  </span>
                  <ChevronRight className="mt-1 size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ol>
          <div className="mt-6 rounded-2xl bg-spark-soft p-4 text-sm leading-relaxed">{result.note}</div>
          <Button variant="accent" size="lg" className="mt-8 w-full" onClick={() => navigate("/today", { replace: true })}>
            Go to today <ArrowRight />
          </Button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------- steps

  let body: ReactNode;
  switch (current) {
    case "areas":
      body = (
        <>
          <StepTitle title="What would you like to work on?" subtitle="Pick as many as you like. This only shapes your starting plan." />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {AREAS.map((a) => {
              const on = areas.includes(a.value);
              return (
                <button
                  key={a.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setAreas(toggle(areas, a.value))}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    on ? "border-accent bg-accent-soft" : "border-border bg-surface hover:bg-surface-2",
                  )}
                >
                  <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border", on ? "border-accent bg-accent text-accent-fg" : "border-border")}>
                    {on && <Check className="size-3.5" aria-hidden />}
                  </span>
                  <span>
                    <span className="block font-semibold">{a.label}</span>
                    <span className="block text-sm text-muted">{a.hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {!canNext && <p className="mt-4 text-sm text-muted">Choose at least one to continue.</p>}
        </>
      );
      break;
    case "goal":
      body = (
        <>
          <StepTitle optional title="One goal that really matters" subtitle="Just one, in your own words. You can add more later." />
          <div className="space-y-4">
            <Field label="Your goal" htmlFor="goal-title" error={fields.mainGoal} hint="For example: Get a junior developer job, Run a 5 km race">
              <Input id="goal-title" value={goal.title} maxLength={160} onChange={(e) => setGoal({ ...goal, title: e.target.value })} />
            </Field>
            <Field label="Area of life" htmlFor="goal-category" error={fields.goalCategory}>
              <Select id="goal-category" value={goal.category} onChange={(e) => setGoal({ ...goal, category: e.target.value as GoalCategory })}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c.charAt(0) + c.slice(1).toLowerCase()}</option>
                ))}
              </Select>
            </Field>
            <Field label="Why does it matter to you?" htmlFor="goal-why" error={fields.goalWhy} hint="Your reason is what you'll come back to on hard days.">
              <Textarea id="goal-why" value={goal.why} maxLength={500} onChange={(e) => setGoal({ ...goal, why: e.target.value })} />
            </Field>
          </div>
        </>
      );
      break;
    case "obstacles":
      body = (
        <>
          <StepTitle title="What tends to get in the way?" subtitle="Everyone has something. Knowing yours helps us suggest the right first steps." />
          <fieldset>
            <legend className="mb-3 text-sm font-semibold">Struggles</legend>
            <div className="flex flex-wrap gap-2">
              {STRUGGLES.map((s) => (
                <Chip key={s.value} selected={struggles.includes(s.value)} onClick={() => setStruggles(toggle(struggles, s.value))}>{s.label}</Chip>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-8">
            <legend className="mb-3 text-sm font-semibold">Common distractions</legend>
            <div className="flex flex-wrap gap-2">
              {DISTRACTIONS.map((s) => (
                <Chip key={s.value} selected={distractions.includes(s.value)} onClick={() => setDistractions(toggle(distractions, s.value))}>{s.label}</Chip>
              ))}
            </div>
          </fieldset>
          <Note className="mt-6">Nothing here is shared. You can leave both empty.</Note>
        </>
      );
      break;
    case "habits":
      body = (
        <>
          <StepTitle optional title="One habit to build, one to ease off" subtitle="Small and specific beats big and vague." />
          <div className="space-y-4 rounded-3xl border border-border bg-surface p-5">
            <p className="text-sm font-semibold">A habit to build</p>
            <Field label="Habit" htmlFor="habit-build" error={fields.habitToBuild} hint="For example: Read, Walk, Practise guitar">
              <Input id="habit-build" value={habit.build} maxLength={120} onChange={(e) => setHabit({ ...habit, build: e.target.value })} />
            </Field>
            <Field label="When? After I ___" htmlFor="habit-cue" error={fields.habitCue} hint="Link it to something you already do, like 'pour my morning tea'.">
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-sm text-muted">After I</span>
                <Input id="habit-cue" value={habit.cue} maxLength={190} onChange={(e) => setHabit({ ...habit, cue: e.target.value })} disabled={!habit.build.trim()} />
              </div>
            </Field>
            <Field label="Two-minute version" htmlFor="habit-min" error={fields.habitMinimum} hint="The tiny version you can do even on a hard day: 'read one page'.">
              <Input id="habit-min" value={habit.minimum} maxLength={200} onChange={(e) => setHabit({ ...habit, minimum: e.target.value })} disabled={!habit.build.trim()} />
            </Field>
          </div>
          <div className="mt-4 space-y-4 rounded-3xl border border-border bg-surface p-5">
            <p className="text-sm font-semibold">A habit to reduce</p>
            <Field label="Habit" htmlFor="habit-reduce" error={fields.habitToReduce} hint="For example: Late-night scrolling. We'll explore it gently - slips are information, not failure.">
              <Input id="habit-reduce" value={habit.reduce} maxLength={120} onChange={(e) => setHabit({ ...habit, reduce: e.target.value })} />
            </Field>
          </div>
        </>
      );
      break;
    case "skill":
      body = (
        <>
          <StepTitle optional title="A skill you'd like to learn" subtitle="Each track is a roadmap of exercises and projects, not just videos." />
          {tracks.isLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
            </div>
          ) : tracks.isError ? (
            <ErrorState message={errorMessage(tracks.error, "We couldn't load the skill tracks.")} onRetry={() => tracks.refetch()} />
          ) : !tracks.data?.length ? (
            <EmptyState icon={<GraduationCap />} title="No skill tracks yet" description="You can skip this step and explore the academy later." />
          ) : (
            <div role="radiogroup" aria-label="Skill track" className="grid gap-3">
              {tracks.data.map((t) => {
                const on = skill.track === t.code;
                return (
                  <button
                    key={t.code}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setSkill({ ...skill, track: on ? null : t.code })}
                    className={cn(
                      "cursor-pointer rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      on ? "border-accent bg-accent-soft" : "border-border bg-surface hover:bg-surface-2",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{t.title}</span>
                      <span className="shrink-0 text-xs text-muted">~{t.estHours} h</span>
                    </span>
                    <span className="mt-1 line-clamp-2 block text-sm text-muted">{t.summary}</span>
                  </button>
                );
              })}
            </div>
          )}
          {skill.track && (
            <div className="mt-6">
              <p className="mb-2 text-sm font-semibold">Where are you honestly starting from?</p>
              <Segmented
                label="Current level"
                value={String(skill.level)}
                onChange={(v) => setSkill({ ...skill, level: Number(v) })}
                options={LEVELS.map((l) => ({ value: String(l.value), label: l.label }))}
              />
              <p className="mt-2 text-sm text-muted">{LEVELS[skill.level]?.hint}. Starting lower is fine - you'll skip what you already know.</p>
            </div>
          )}
        </>
      );
      break;
    case "routine":
      body = (
        <>
          <StepTitle title="Your rough routine" subtitle="Approximate is fine. It helps us place reminders and suggest focus blocks." />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TimeField id="wake" label="I usually wake up" value={routine.wake} onChange={(m) => setRoutine({ ...routine, wake: m })} error={fields.wakeMinute} />
            <TimeField id="sleep" label="I usually go to sleep" value={routine.sleep} onChange={(m) => setRoutine({ ...routine, sleep: m })} error={fields.sleepMinute} />
            <TimeField id="work-start" label="Work or study starts" value={routine.workStart} onChange={(m) => setRoutine({ ...routine, workStart: m })} error={fields.workStartMinute} />
            <TimeField id="work-end" label="Work or study ends" value={routine.workEnd} onChange={(m) => setRoutine({ ...routine, workEnd: m })} error={fields.workEndMinute} />
          </div>
          <div className="mt-6">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="growth" className="text-sm font-medium">Time for growth each day</label>
              <span className="font-display text-lg font-semibold tabular">{fmtMinutes(routine.growth)}</span>
            </div>
            <input
              id="growth"
              type="range"
              min={0}
              max={240}
              step={5}
              value={routine.growth}
              onChange={(e) => setRoutine({ ...routine, growth: Number(e.target.value) })}
              className="mt-2 w-full cursor-pointer accent-[var(--accent)]"
              aria-valuetext={fmtMinutes(routine.growth)}
            />
            <Note>Be realistic - 20 honest minutes beats 2 planned hours. Focus, learning and habits all count.</Note>
          </div>
          <fieldset className="mt-8">
            <legend className="mb-3 text-sm font-semibold">How should your coach talk to you?</legend>
            <div role="radiogroup" aria-label="Coaching style" className="grid gap-3">
              {STYLES.map((s) => {
                const on = routine.style === s.value;
                return (
                  <button
                    key={s.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setRoutine({ ...routine, style: s.value })}
                    className={cn(
                      "cursor-pointer rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      on ? "border-accent bg-accent-soft" : "border-border bg-surface hover:bg-surface-2",
                    )}
                  >
                    <span className="block font-semibold">{s.label}</span>
                    <span className="mt-0.5 block text-sm italic text-muted">{s.example}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <Note className="mt-4">Time zone: {timezone ?? "your account default"} (detected from this device; change it any time in Settings).</Note>
        </>
      );
      break;
  }

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="mx-auto flex w-full max-w-xl items-center justify-between gap-3 px-4 pt-6">
        <Logo to="/onboarding" />
        <Button variant="ghost" size="sm" onClick={skipAll} disabled={submit.isPending}>
          Skip for now
        </Button>
      </header>

      <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-32 pt-8">
        <div className="mb-8 flex items-center gap-2" aria-label={`Step ${step + 1} of ${STEPS.length}`} role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}>
          {STEPS.map((s, i) => (
            <span
              key={s}
              className={cn("h-2 rounded-full transition-all", i === step ? "w-8 bg-accent" : i < step ? "w-2 bg-accent/60" : "w-2 bg-border")}
            />
          ))}
          <span className="ml-2 text-xs text-muted tabular">{step + 1} / {STEPS.length}</span>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.section
            key={current}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            {body}
          </motion.section>
        </AnimatePresence>
      </main>

      <footer className="pb-safe fixed inset-x-0 bottom-0 border-t border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-xl items-center gap-2 px-4 py-3">
          <Button variant="ghost" onClick={back} disabled={step === 0 || submit.isPending} aria-label="Back">
            <ArrowLeft /> <span className="hidden sm:inline">Back</span>
          </Button>
          <div className="ml-auto flex items-center gap-2">
            {OPTIONAL.has(current) && (
              <Button variant="ghost" onClick={skipStep} disabled={submit.isPending}>
                Skip
              </Button>
            )}
            <Button variant="accent" onClick={next} disabled={!canNext} loading={last && submit.isPending}>
              {last ? "Create my plan" : "Next"} {!last && <ArrowRight />}
            </Button>
          </div>
        </div>
      </footer>
    </div>
  );
}
