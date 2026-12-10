import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, CloudRain, CornerDownRight, Inbox, Pause, Play, Plus, Volume2, VolumeX, Waves, Wind, X, Zap } from "lucide-react";
import { ApiError, errorMessage, http } from "@/lib/api";
import { useAction, useNow } from "@/lib/hooks";
import { hms } from "@/lib/format";
import type { DistractionCategory, FocusSession, ResumeHint, Settings, Task } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { ErrorState, Segmented, Select, Spinner, Switch } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note } from "@/components/layout/Shared";
import { BreakTimer } from "./BreakTimer";

type Sound = "NONE" | "RAIN" | "BROWN" | "WHITE";

const CURRENT_KEY = ["focus", "current"] as const;
const PRESETS = [15, 25, 45, 60, 90];
const SOUND_OPTIONS: { value: Sound; label: React.ReactNode }[] = [
  { value: "NONE", label: <span className="inline-flex items-center gap-1.5"><VolumeX className="size-4" aria-hidden />Silence</span> },
  { value: "RAIN", label: <span className="inline-flex items-center gap-1.5"><CloudRain className="size-4" aria-hidden />Rain</span> },
  { value: "BROWN", label: <span className="inline-flex items-center gap-1.5"><Waves className="size-4" aria-hidden />Brown</span> },
  { value: "WHITE", label: <span className="inline-flex items-center gap-1.5"><Wind className="size-4" aria-hidden />White</span> },
];
const TIMER_NOTE = "The timer measures time in the session, not attention - your rating tells that part.";
const PARK_HINT = "Writing down the next step makes resuming easier and lets your mind let go of this work for now.";
const SOUND_LABEL: Record<Sound, string> = { NONE: "silence", RAIN: "rain", BROWN: "brown noise", WHITE: "white noise" };
const RITUAL_ITEMS = [
  { key: "phone", short: "Phone away", label: "Phone in another room or do-not-disturb on" },
  { key: "tabs", short: "Tabs closed", label: "Unrelated tabs and apps closed" },
  { key: "water", short: "Water nearby", label: "Water nearby" },
  { key: "intention", short: "Outcome is clear", label: "I can say my intention in one sentence" },
] as const;
/** The last duration the user picked - starting again should take one tap, not a re-decision. */
const LAST_PRESET_KEY = "momentum.focus.lastPreset";
function readLastPreset(): string {
  try {
    return localStorage.getItem(LAST_PRESET_KEY) ?? "";
  } catch {
    return "";
  }
}
type Depth = "DEEP" | "SHALLOW";

interface DistractionResult {
  id: string;
  inboxTaskId?: string | null;
  category: string;
  triggerSource: "INTERNAL" | "EXTERNAL";
  message: string;
}

// ------------------------------------------------------------------ ambient sound (Web Audio, no files)

type AudioCtor = typeof AudioContext;
function audioCtor(): AudioCtor | undefined {
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext;
}

/** A seamless looping noise buffer: white, brown (integrated) or rain-like (soft noise + sparse droplets). */
function noiseBuffer(ctx: AudioContext, kind: Sound): AudioBuffer {
  const len = ctx.sampleRate * 6;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "BROWN") {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else if (kind === "RAIN") {
      last = 0.97 * last + 0.03 * w;
      const drop = Math.random() < 0.0015 ? (Math.random() * 2 - 1) * 0.6 : 0;
      d[i] = w * 0.35 + last * 2 + drop;
    } else {
      d[i] = w * 0.6;
    }
  }
  // remove the drift so the loop point doesn't click
  const drift = d[len - 1]! - d[0]!;
  for (let i = 0; i < len; i++) d[i] = d[i]! - (drift * i) / len;
  return buf;
}

function useAmbientSound(sound: Sound, active: boolean) {
  const ctxRef = useRef<AudioContext | null>(null);
  const nodes = useRef<{ src: AudioBufferSourceNode; gain: GainNode; kind: Sound } | null>(null);
  const suspendTimer = useRef<number | undefined>(undefined);
  const [blocked, setBlocked] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    window.clearTimeout(suspendTimer.current);
    const ctx = ctxRef.current;
    if (!active || sound === "NONE") {
      if (ctx && nodes.current) {
        nodes.current.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
        suspendTimer.current = window.setTimeout(() => void ctx.suspend().catch(() => undefined), 700);
      }
      return;
    }
    const Ctor = audioCtor();
    if (!Ctor) return;
    const c = ctx ?? new Ctor();
    ctxRef.current = c;
    if (!nodes.current || nodes.current.kind !== sound) {
      if (nodes.current) {
        try {
          nodes.current.src.stop();
        } catch {
          /* already stopped */
        }
        nodes.current.src.disconnect();
      }
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(c, sound);
      src.loop = true;
      const filter = c.createBiquadFilter();
      if (sound === "RAIN") {
        filter.type = "bandpass";
        filter.frequency.value = 1400;
        filter.Q.value = 0.5;
      } else {
        filter.type = "lowpass";
        filter.frequency.value = sound === "BROWN" ? 900 : 7000;
      }
      const gain = c.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(c.destination);
      src.start();
      nodes.current = { src, gain, kind: sound };
    }
    nodes.current.gain.gain.setTargetAtTime(sound === "WHITE" ? 0.06 : 0.12, c.currentTime, 0.6);
    c.resume()
      .then(() => setBlocked(c.state !== "running"))
      .catch(() => setBlocked(true));
  }, [sound, active, nonce]);

  useEffect(
    () => () => {
      window.clearTimeout(suspendTimer.current);
      void ctxRef.current?.close().catch(() => undefined);
      ctxRef.current = null;
      nodes.current = null;
    },
    [],
  );

  return { blocked: blocked && active && sound !== "NONE", retry: () => setNonce((n) => n + 1) };
}

/** One short, soft two-note tone. No alarm, no repeat. */
function softTone() {
  const Ctor = audioCtor();
  if (!Ctor) return;
  try {
    const ctx = new Ctor();
    const t = ctx.currentTime;
    [523.25, 783.99].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * 0.35);
      g.gain.linearRampToValueAtTime(0.08, t + i * 0.35 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.35 + 1.6);
      osc.connect(g).connect(ctx.destination);
      osc.start(t + i * 0.35);
      osc.stop(t + i * 0.35 + 1.7);
    });
    window.setTimeout(() => void ctx.close().catch(() => undefined), 2600);
  } catch {
    /* audio not available - the screen itself is the signal */
  }
}

// ------------------------------------------------------------------ screen

export default function FocusMode() {
  const q = useQuery({
    queryKey: CURRENT_KEY,
    queryFn: () => http.get<FocusSession | null>("/focus/current"),
    refetchInterval: 60_000,
  });
  const { refetch } = q;

  // sleeping tabs / suspended laptops: re-sync with the server the moment the tab is visible again
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refetch();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refetch]);

  return (
    <div className="min-h-dvh bg-bg text-fg">
      {q.isPending ? (
        <div className="grid min-h-dvh place-items-center">
          <Spinner />
        </div>
      ) : q.isError ? (
        <div className="grid min-h-dvh place-items-center px-4">
          <div>
            <ErrorState message={errorMessage(q.error, "We couldn't load your focus session.")} onRetry={() => void refetch()} />
            <div className="text-center">
              <Link to="/today" className="text-sm text-muted underline">
                Back to today
              </Link>
            </div>
          </div>
        </div>
      ) : q.data ? (
        <Live key={q.data.id} session={q.data} fetchedAt={q.dataUpdatedAt} />
      ) : (
        <Setup />
      )}
    </div>
  );
}

function TopBar({ children }: { children?: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-2 px-4 pt-4">
      <Link
        to="/today"
        className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-fg"
      >
        <X className="size-4" aria-hidden /> Exit
      </Link>
      <div className="flex items-center gap-1">{children}</div>
    </div>
  );
}

// ------------------------------------------------------------------ setup

function Setup() {
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const settings = useQuery({ queryKey: ["settings", "me"], queryFn: () => http.get<Settings>("/users/me/settings") });
  const tasks = useQuery({ queryKey: ["tasks", "OPEN"], queryFn: () => http.get<Task[]>("/tasks", { view: "OPEN" }) });

  const paramMinutes = Number(params.get("minutes"));
  const validParamMinutes = Number.isFinite(paramMinutes) && paramMinutes >= 1 && paramMinutes <= 480 ? Math.round(paramMinutes) : null;

  const [taskId, setTaskId] = useState(params.get("task") ?? "");
  const [intention, setIntention] = useState("");
  const [touchedIntention, setTouchedIntention] = useState(false);
  const [preset, setPreset] = useState<string>(
    validParamMinutes ? (PRESETS.includes(validParamMinutes) || validParamMinutes === 2 ? String(validParamMinutes) : "custom") : readLastPreset(),
  );
  const [more, setMore] = useState(false);
  const [custom, setCustom] = useState(validParamMinutes ? String(validParamMinutes) : "");
  const [breakMin, setBreakMin] = useState("");
  const [sound, setSound] = useState<Sound | "">("");
  const [depth, setDepth] = useState<Depth>("DEEP");
  const [ritual, setRitual] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const resume = useQuery({
    queryKey: ["focus", "resume-hint", taskId || null],
    queryFn: () => http.get<ResumeHint | null>("/focus/resume-hint", { taskId: taskId || undefined }),
  });
  const resumeHint = resume.data ?? null;
  const ritualCount = RITUAL_ITEMS.filter((i) => ritual[i.key]).length;
  const ritualDone = ritualCount === RITUAL_ITEMS.length;

  const taskList = tasks.data ?? [];
  const selectedTask = taskList.find((t) => t.id === taskId) ?? null;

  // prefill the outcome from the task (still editable) unless the user has typed something
  useEffect(() => {
    if (!touchedIntention && selectedTask) setIntention(selectedTask.title);
  }, [selectedTask, touchedIntention]);

  const defMin = settings.data?.defaultFocusMinutes ?? 25;
  const presetEff = preset || (PRESETS.includes(defMin) ? String(defMin) : "custom");
  const customEff = custom || String(defMin);
  const breakEff = breakMin !== "" ? breakMin : String(settings.data?.defaultBreakMinutes ?? 5);
  const soundEff: Sound = sound || settings.data?.focusSound || "NONE";

  const start = useMutation({
    mutationFn: (body: Record<string, unknown>) => http.post<FocusSession>("/focus/sessions", body),
    onSuccess: (s) => {
      qc.setQueryData(CURRENT_KEY, s);
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      void qc.invalidateQueries({ queryKey: ["tasks"] });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) {
        toast("A session is already running - picking it up.");
        void qc.invalidateQueries({ queryKey: CURRENT_KEY });
      } else if (e instanceof ApiError && Object.keys(e.fields).length > 0) {
        setErrors(e.fields);
      } else {
        toast.error(errorMessage(e));
      }
    },
  });

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const errs: Record<string, string> = {};
    const text = intention.trim();
    if (!text) errs.intention = "Write the outcome you want from this session.";
    const open = presetEff === "open";
    const planned = presetEff === "custom" ? Number(customEff) : Number(presetEff);
    if (!open && (!Number.isFinite(planned) || planned < 1 || planned > 480)) errs.plannedMinutes = "Choose 1 to 480 minutes.";
    const brk = Number(breakEff);
    if (!Number.isFinite(brk) || brk < 0 || brk > 60) errs.breakMinutes = "Break can be 0 to 60 minutes.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      if (presetEff !== "custom") localStorage.setItem(LAST_PRESET_KEY, presetEff);
    } catch {
      /* ignore */
    }
    start.mutate({
      taskId: taskId || null,
      intention: text,
      mode: open ? "OPEN" : "TIMER",
      plannedMinutes: open ? null : Math.round(planned),
      breakMinutes: Math.round(brk),
      sound: soundEff,
      ritualDone,
      depth,
    });
  };

  const continueFromHint = (h: ResumeHint) => {
    setTouchedIntention(true);
    setIntention(h.parkNote.slice(0, 300));
    if (h.taskId && !taskId) setTaskId(h.taskId);
    window.setTimeout(() => document.getElementById("focus-intention")?.focus(), 0);
  };

  const quickTasks = taskList.slice(0, 4);
  const durations = [{ v: "2", l: "2 min" }, ...PRESETS.map((p) => ({ v: String(p), l: `${p} min` })), { v: "custom", l: "Custom" }, { v: "open", l: "No limit" }];

  return (
    <>
      <TopBar>
        <Link to="/focus/history" className="rounded-full px-3 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-fg">
          Sessions
        </Link>
        <Link to="/distractions" className="rounded-full px-3 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-fg">
          Distractions
        </Link>
      </TopBar>
      <main className="mx-auto w-full max-w-lg px-4 pb-16 pt-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-strong">Focus</p>
        <h1 className="mt-1 font-display text-3xl leading-tight tracking-tight">What will this session produce?</h1>
        <p className="mt-1.5 text-[15px] text-muted">One outcome, one block of time. Everything else can wait.</p>

        <form onSubmit={submit} className="mt-6 space-y-6" noValidate>
          {quickTasks.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Work on a task</p>
              <div className="flex flex-wrap gap-2">
                {quickTasks.map((t) => {
                  const on = taskId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setTaskId(on ? "" : t.id);
                        setTouchedIntention(false);
                        if (on) setIntention("");
                      }}
                      className={cn(
                        "max-w-full cursor-pointer truncate rounded-full border px-3 py-1.5 text-sm transition-colors",
                        on ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2",
                      )}
                    >
                      {t.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {resumeHint && (
            <div className="rounded-2xl border border-border bg-accent-soft px-4 py-3 text-sm">
              <p className="flex items-center gap-1.5 font-medium text-accent-strong">
                <CornerDownRight className="size-4 shrink-0" aria-hidden /> Last time you stopped here
              </p>
              <p className="mt-1 break-words text-fg">{resumeHint.parkNote}</p>
              {(resumeHint.taskTitle || resumeHint.intention) && (
                <p className="mt-0.5 break-words text-xs text-muted">From: {resumeHint.taskTitle ?? resumeHint.intention}</p>
              )}
              <Button type="button" variant="secondary" size="sm" className="mt-2" onClick={() => continueFromHint(resumeHint)}>
                Continue from there
              </Button>
            </div>
          )}

          <Field label="By the end of this session I will have…" htmlFor="focus-intention" error={errors.intention}>
            <Input
              id="focus-intention"
              value={intention}
              maxLength={300}
              autoFocus
              className="h-12 text-base"
              aria-invalid={!!errors.intention}
              aria-describedby={errors.intention ? "focus-intention-error" : undefined}
              placeholder='e.g. "Token generation implemented"'
              onChange={(e) => {
                setTouchedIntention(true);
                setIntention(e.target.value);
              }}
            />
          </Field>

          <div className="space-y-2">
            <p className="text-sm font-medium">How long?</p>
            <div role="radiogroup" aria-label="Duration" className="flex flex-wrap gap-2">
              {durations.map((o) => (
                <button
                  key={o.v}
                  type="button"
                  role="radio"
                  aria-checked={presetEff === o.v}
                  onClick={() => setPreset(o.v)}
                  className={cn(
                    "cursor-pointer rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                    presetEff === o.v ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface text-fg hover:bg-surface-2",
                  )}
                >
                  {o.l}
                </button>
              ))}
            </div>
            {presetEff === "2" && <p className="text-[13px] text-muted">Can't get going? Two minutes is enough to start - keep going if it flows.</p>}
            {presetEff === "custom" && (
              <Field label="Minutes" htmlFor="focus-custom" error={errors.plannedMinutes} className="max-w-40">
                <Input
                  id="focus-custom"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={480}
                  value={customEff}
                  aria-invalid={!!errors.plannedMinutes}
                  onChange={(e) => setCustom(e.target.value)}
                />
              </Field>
            )}
            {presetEff === "open" && <p className="text-[13px] text-muted">No countdown - a calm stopwatch. Finish whenever the work is done.</p>}
            {presetEff !== "custom" && errors.plannedMinutes && (
              <p role="alert" className="text-[13px] text-danger">
                {errors.plannedMinutes}
              </p>
            )}
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">
              Before you start <span className="font-normal text-muted">- the same short ritual each time tells your brain it's work time</span>
            </legend>
            <div className="flex flex-wrap gap-2 pt-1">
              {RITUAL_ITEMS.map((i) => {
                const on = !!ritual[i.key];
                return (
                  <button
                    key={i.key}
                    type="button"
                    aria-pressed={on}
                    title={i.label}
                    onClick={() => setRitual((r) => ({ ...r, [i.key]: !on }))}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors",
                      on ? "border-success/40 bg-success-soft text-success" : "border-dashed border-border text-muted hover:text-fg",
                    )}
                  >
                    {on ? <CheckCircle2 className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />} {i.short}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <Button type="submit" variant="accent" size="lg" className="h-14 w-full text-base" loading={start.isPending}>
            <Play /> Start focus
          </Button>

          <div className="rounded-2xl border border-border">
            <button
              type="button"
              onClick={() => setMore((v) => !v)}
              aria-expanded={more}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-sm font-medium text-muted hover:text-fg"
            >
              More options <span className="text-xs font-normal">{depth === "DEEP" ? "Deep" : "Shallow"} · {breakEff} min break · {SOUND_LABEL[soundEff]}</span>
            </button>
            {more && (
              <div className="space-y-5 border-t border-border px-4 py-4">
                <Field
                  label="Any open task"
                  htmlFor="focus-task"
                  hint={tasks.isError ? "Couldn't load your tasks - you can still start without one." : undefined}
                >
                  <Select id="focus-task" value={taskId} onChange={(e) => setTaskId(e.target.value)} disabled={tasks.isPending}>
                    <option value="">{tasks.isPending ? "Loading tasks…" : "No task - just an outcome"}</option>
                    {taskList.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                        {t.goalTitle ? ` · ${t.goalTitle}` : ""}
                      </option>
                    ))}
                    {taskId && !selectedTask && !tasks.isPending && <option value={taskId}>Selected task</option>}
                  </Select>
                </Field>
                <div className="space-y-2">
                  <p className="text-sm font-medium">Kind of work</p>
                  <Segmented<Depth>
                    label="Kind of work"
                    value={depth}
                    onChange={setDepth}
                    options={[
                      { value: "DEEP", label: "Deep" },
                      { value: "SHALLOW", label: "Shallow" },
                    ]}
                  />
                  <p className="text-[13px] text-muted">
                    {depth === "DEEP"
                      ? "Deep: one demanding task that needs your full attention (writing, coding, studying)."
                      : "Shallow: lighter admin work - email, messages, forms. Useful, just less demanding."}
                  </p>
                </div>
                <Field label="Break after (minutes)" htmlFor="focus-break" error={errors.breakMinutes} className="max-w-40">
                  <Input
                    id="focus-break"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={60}
                    value={breakEff}
                    aria-invalid={!!errors.breakMinutes}
                    onChange={(e) => setBreakMin(e.target.value)}
                  />
                </Field>
                <div className="space-y-2">
                  <p className="text-sm font-medium">Background sound</p>
                  <Segmented<Sound> label="Background sound" value={soundEff} onChange={setSound} options={SOUND_OPTIONS} />
                  <p className="text-[13px] text-muted">Generated in your browser. You can mute it any time.</p>
                </div>
              </div>
            )}
          </div>
          <Note className="text-center">{TIMER_NOTE}</Note>
        </form>
      </main>
    </>
  );
}

// ------------------------------------------------------------------ live session

function ProgressRing({ progress, children }: { progress: number; children: React.ReactNode }) {
  const r = 92;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[300px]">
      <svg viewBox="0 0 200 200" className="size-full -rotate-90" aria-hidden>
        <circle cx="100" cy="100" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="6" />
        <circle
          cx="100"
          cy="100"
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - p)}
          style={{ transition: "stroke-dashoffset 1s linear" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

function Live({ session: s, fetchedAt }: { session: FocusSession; fetchedAt: number }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const now = useNow(1000);
  const [reviewing, setReviewing] = useState(false);
  const [distractOpen, setDistractOpen] = useState(false);
  const [abandonOpen, setAbandonOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  // timing: never decrement a counter - derive everything from the server's values + time since the response arrived
  const running = s.status === "RUNNING";
  const elapsed = (s.elapsedSeconds ?? 0) + (running ? Math.max(0, (now - fetchedAt) / 1000) : 0);
  const planned = s.mode === "TIMER" ? s.plannedSeconds : null;
  const remaining = planned != null ? planned - elapsed : null;
  const timeUp = planned != null && (remaining! <= 0 || s.timeUp === true);
  const showReview = reviewing || timeUp;

  const sound = (s.sound as Sound) ?? "NONE";
  const ambient = useAmbientSound(sound, running && !muted && !showReview);

  // a single soft tone when the countdown reaches zero while the page is open
  const toned = useRef(false);
  const wasUp = useRef(timeUp);
  useEffect(() => {
    if (timeUp && !wasUp.current && !toned.current) {
      toned.current = true;
      softTone();
    }
    wasUp.current = timeUp;
  }, [timeUp]);

  // remaining time in the tab title
  const display = planned != null ? hms(Math.max(0, remaining!)) : hms(elapsed);
  useEffect(() => {
    const original = document.title;
    return () => {
      document.title = original;
    };
  }, []);
  useEffect(() => {
    document.title = timeUp ? "Session complete · Focus" : `${s.status === "PAUSED" ? "Paused " : ""}${display} · ${s.intention}`;
  }, [display, timeUp, s.status, s.intention]);

  // the "return to" message fades after a while
  useEffect(() => {
    if (!message) return;
    const t = window.setTimeout(() => setMessage(null), 20_000);
    return () => window.clearTimeout(t);
  }, [message]);

  const setCurrent = (next: FocusSession | null) => qc.setQueryData(CURRENT_KEY, next);
  const refreshOnError = () => void qc.invalidateQueries({ queryKey: CURRENT_KEY });

  const togglePause = useMutation({
    mutationFn: () => http.post<FocusSession>(`/focus/sessions/${s.id}/${running ? "pause" : "resume"}`),
    onSuccess: setCurrent,
    onError: (e) => {
      toast.error(errorMessage(e));
      refreshOnError();
    },
  });
  const extend = useMutation({
    mutationFn: () => http.post<FocusSession>(`/focus/sessions/${s.id}/extend`, { minutes: 10 }),
    onSuccess: (d) => {
      setCurrent(d);
      setReviewing(false);
      toast.success("10 more minutes added");
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      refreshOnError();
    },
  });

  const progress = planned ? elapsed / planned : 0;

  return (
    <>
      <TopBar>
        {sound !== "NONE" && !showReview && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={muted ? "Unmute ambient sound" : "Mute ambient sound"}
            aria-pressed={muted}
            onClick={() => {
              setMuted((m) => !m);
              ambient.retry();
            }}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </Button>
        )}
      </TopBar>

      <main className="mx-auto flex w-full max-w-lg flex-col items-center px-4 pb-16 pt-4 text-center">
        {showReview ? (
          <Review session={s} timeUp={timeUp} onBack={timeUp ? undefined : () => setReviewing(false)} onExtend={() => extend.mutate()} extending={extend.isPending} navigate={navigate} />
        ) : (
          <>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-strong">
              {s.status === "PAUSED" ? "Paused" : s.mode === "OPEN" ? "Continuous focus" : "In focus"}
            </p>
            <h1 className="mt-2 max-w-md break-words font-display text-2xl leading-snug tracking-tight sm:text-3xl">{s.intention}</h1>
            {(s.taskTitle || s.goalTitle) && (
              <p className="mt-1 text-sm text-muted">
                {s.taskTitle}
                {s.taskTitle && s.goalTitle ? " · " : ""}
                {s.goalTitle}
              </p>
            )}

            <div className="mt-8 w-full">
              {planned != null ? (
                <ProgressRing progress={progress}>
                  <span className={cn("font-display text-5xl tabular sm:text-6xl", s.status === "PAUSED" && "text-muted")} aria-live="off">
                    {display}
                  </span>
                  <span className="mt-1 text-xs text-muted">left of {hms(planned)}</span>
                </ProgressRing>
              ) : (
                <div className="py-14">
                  <span className={cn("font-display text-6xl tabular sm:text-7xl", s.status === "PAUSED" && "text-muted")}>{display}</span>
                  <p className="mt-2 text-xs text-muted">time in session</p>
                </div>
              )}
            </div>

            {message && (
              <div role="status" className="mt-4 flex items-start gap-2 rounded-2xl bg-accent-soft px-4 py-3 text-left text-sm text-accent-strong">
                <span className="flex-1">{message}</span>
                <button type="button" aria-label="Dismiss" onClick={() => setMessage(null)} className="cursor-pointer text-muted hover:text-fg">
                  <X className="size-4" />
                </button>
              </div>
            )}
            {ambient.blocked && !muted && (
              <button type="button" onClick={ambient.retry} className="mt-3 cursor-pointer text-xs text-muted underline">
                Tap to play the ambient sound
              </button>
            )}

            <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
              <Button variant="accent" size="lg" onClick={() => togglePause.mutate()} loading={togglePause.isPending}>
                {running ? <Pause /> : <Play />} {running ? "Pause" : "Resume"}
              </Button>
              {planned != null && (
                <Button variant="outline" size="lg" onClick={() => extend.mutate()} loading={extend.isPending}>
                  <Plus /> 10 min
                </Button>
              )}
              <Button variant="outline" size="lg" onClick={() => setReviewing(true)}>
                <CheckCircle2 /> Finish
              </Button>
            </div>

            <button
              type="button"
              onClick={() => setDistractOpen(true)}
              className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-full border border-dashed border-border px-5 py-2.5 text-sm font-medium text-muted transition-colors hover:border-accent hover:text-fg"
            >
              <Zap className="size-4" aria-hidden /> I got distracted
            </button>
            {s.interruptions > 0 && (
              <p className="mt-2 text-xs text-muted">
                {s.interruptions} interruption{s.interruptions === 1 ? "" : "s"} noted - noticing them is the skill.
              </p>
            )}

            <button type="button" onClick={() => setAbandonOpen(true)} className="mt-8 cursor-pointer text-xs text-muted underline-offset-4 hover:underline">
              Give up this session
            </button>
            <Note className="mt-6 max-w-sm text-center">{TIMER_NOTE}</Note>
          </>
        )}
      </main>

      <DistractionSheet
        sessionId={s.id}
        open={distractOpen}
        onOpenChange={setDistractOpen}
        onLogged={(msg) => {
          setMessage(msg);
          void qc.invalidateQueries({ queryKey: CURRENT_KEY });
        }}
      />
      <AbandonDialog session={s} open={abandonOpen} onOpenChange={setAbandonOpen} navigate={navigate} />
    </>
  );
}

// ------------------------------------------------------------------ distraction capture (two taps)

const MINUTE_CHIPS = [0, 2, 5, 10, 15];

function DistractionSheet({
  sessionId,
  open,
  onOpenChange,
  onLogged,
}: {
  sessionId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onLogged: (message: string) => void;
}) {
  const cats = useQuery({
    queryKey: ["focus", "distraction-categories"],
    queryFn: () => http.get<DistractionCategory[]>("/distractions/categories"),
    staleTime: Infinity,
  });
  const [cat, setCat] = useState<DistractionCategory | null>(null);
  const [trigger, setTrigger] = useState<"INTERNAL" | "EXTERNAL">("INTERNAL");
  const [actedOn, setActedOn] = useState(false);
  const [lost, setLost] = useState(0);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) {
      setCat(null);
      setActedOn(false);
      setLost(0);
      setNote("");
    }
  }, [open]);

  const log = useAction<boolean, DistractionResult>(
    (toInbox) =>
      http.post<DistractionResult>(`/focus/sessions/${sessionId}/distractions`, {
        category: cat!.code,
        triggerSource: trigger,
        actedOn,
        minutesLost: lost,
        note: note.trim() || null,
        toInbox: toInbox && !!note.trim(),
      }),
    {
      invalidate: [["tasks"]],
      onSuccess: (d) => {
        onOpenChange(false);
        onLogged(d.inboxTaskId ? `Saved to your inbox for later. ${d.message}` : d.message);
      },
    },
  );
  const isThought = cat?.code === "THOUGHT";
  const offerInbox = !!cat && (isThought || note.trim() !== "");
  const noteField = (
    <Field
      label={isThought ? "What's the thought? (optional)" : "Note"}
      htmlFor="distraction-note"
      hint={isThought ? "Write it down so you don't have to hold it - or act on it - right now." : undefined}
    >
      <Input
        id="distraction-note"
        value={note}
        maxLength={300}
        onChange={(e) => setNote(e.target.value)}
        placeholder={isThought ? "e.g. Reply to Rafi about Friday" : "Optional"}
      />
    </Field>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>What pulled you away?</DialogTitle>
          <DialogDescription>Tap one, then log it. It's just information.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 overflow-y-auto px-5 pb-5">
          {cats.isPending ? (
            <Spinner />
          ) : cats.isError ? (
            <ErrorState onRetry={() => void cats.refetch()} />
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {(cats.data ?? []).map((c) => (
                <button
                  key={c.code}
                  type="button"
                  aria-pressed={cat?.code === c.code}
                  onClick={() => {
                    setCat(c);
                    setTrigger(c.source);
                  }}
                  className={cn(
                    "min-h-11 cursor-pointer rounded-2xl border px-3 py-2 text-left text-sm font-medium transition-colors",
                    cat?.code === c.code ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2",
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}

          {isThought && noteField}

          {offerInbox ? (
            <div className="space-y-2">
              <Button
                variant="accent"
                size="lg"
                className="w-full"
                disabled={!note.trim()}
                loading={log.isPending && log.variables === true}
                onClick={() => log.mutate(true)}
              >
                <Inbox /> Save it to my inbox for later
              </Button>
              {!note.trim() && <p className="text-center text-xs text-muted">Type the thought above to park it.</p>}
              <Button
                variant="outline"
                className="w-full"
                loading={log.isPending && log.variables === false}
                disabled={log.isPending}
                onClick={() => log.mutate(false)}
              >
                Just log it & return
              </Button>
            </div>
          ) : (
            <Button variant="accent" size="lg" className="w-full" disabled={!cat} loading={log.isPending} onClick={() => log.mutate(false)}>
              Log it & return
            </Button>
          )}

          <details className="rounded-2xl bg-surface-2 px-4 py-3 text-left">
            <summary className="cursor-pointer text-sm font-medium text-muted">More detail (optional)</summary>
            <div className="mt-3 space-y-4">
              <div className="space-y-1.5">
                <p className="text-sm font-medium">Where did it come from?</p>
                <Segmented
                  size="sm"
                  label="Trigger source"
                  value={trigger}
                  onChange={setTrigger}
                  options={[
                    { value: "INTERNAL", label: "From inside (a thought, urge)" },
                    { value: "EXTERNAL", label: "From outside (ping, person)" },
                  ]}
                />
              </div>
              <label className="flex items-center justify-between gap-3 text-sm font-medium">
                Did you act on it?
                <Switch checked={actedOn} onCheckedChange={setActedOn} aria-label="Did you act on it?" />
              </label>
              <div className="space-y-1.5">
                <p className="text-sm font-medium">Minutes lost</p>
                <Segmented
                  size="sm"
                  label="Minutes lost"
                  value={String(lost)}
                  onChange={(v) => setLost(Number(v))}
                  options={MINUTE_CHIPS.map((m) => ({ value: String(m), label: m === 0 ? "None" : `${m}` }))}
                />
              </div>
              {!isThought && noteField}
            </div>
          </details>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ give up

function AbandonDialog({
  session,
  open,
  onOpenChange,
  navigate,
}: {
  session: FocusSession;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const [park, setPark] = useState("");
  const abandon = useAction<void, FocusSession>(
    () =>
      http.post<FocusSession>(`/focus/sessions/${session.id}/abandon`, {
        reviewNote: note.trim() || null,
        parkNote: park.trim() || null,
      }),
    {
      invalidate: [["dashboard"], ["tasks"], ["plan"], ["time"]],
      onSuccess: (d) => {
        qc.setQueryData(CURRENT_KEY, null);
        void qc.invalidateQueries({ queryKey: ["focus"], predicate: (q) => q.queryKey[1] !== "current" });
        onOpenChange(false);
        navigate(`/focus/sessions/${d.id}`, { replace: true });
      },
    },
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>End this session early?</DialogTitle>
          <DialogDescription>That's okay - some sessions don't fit the moment. A short note helps you spot patterns later.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 px-5 pb-5">
          <Field label="What got in the way? (optional)" htmlFor="abandon-note">
            <Textarea id="abandon-note" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <ParkField id="abandon-park" value={park} onChange={setPark} />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Keep going
            </Button>
            <Button variant="danger" loading={abandon.isPending} onClick={() => abandon.mutate()}>
              End session
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ParkField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Park it (optional)" htmlFor={id} hint={PARK_HINT}>
      <Textarea
        id={id}
        value={value}
        maxLength={500}
        rows={2}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Where did you stop, and what is the very next step?"
      />
    </Field>
  );
}

// ------------------------------------------------------------------ completion + review

function RatingChips({ label, value, onChange, low, high }: { label: string; value: number | null; onChange: (v: number) => void; low: string; high: string }) {
  return (
    <div className="space-y-1.5 text-left">
      <p className="text-sm font-medium">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            onClick={() => onChange(n)}
            className={cn(
              "size-11 cursor-pointer rounded-full border text-sm font-semibold transition-colors",
              value === n ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2",
            )}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">
        1 = {low} · 5 = {high}
      </p>
    </div>
  );
}

function Review({
  session: s,
  timeUp,
  onBack,
  onExtend,
  extending,
  navigate,
}: {
  session: FocusSession;
  timeUp: boolean;
  onBack?: () => void;
  onExtend: () => void;
  extending: boolean;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const qc = useQueryClient();
  const [outcome, setOutcome] = useState<"YES" | "PARTLY" | "NO" | null>(null);
  const [quality, setQuality] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [markDone, setMarkDone] = useState(false);
  const [park, setPark] = useState("");

  const complete = useAction<void, FocusSession>(
    () =>
      http.post<FocusSession>(`/focus/sessions/${s.id}/complete`, {
        outcome,
        quality,
        energy,
        reviewNote: note.trim() || null,
        markTaskDone: markDone && !!s.taskId,
        parkNote: park.trim() || null,
      }),
    {
      invalidate: [["dashboard"], ["tasks"], ["plan"], ["time"], ["goals"], ["goal"], ["growth"]],
      onSuccess: (d) => {
        qc.setQueryData(CURRENT_KEY, null);
        void qc.invalidateQueries({ queryKey: ["focus"], predicate: (q) => q.queryKey[1] !== "current" });
        navigate(`/focus/sessions/${d.id}`, { replace: true, state: { justFinished: true } });
      },
    },
  );

  const outcomeOptions = useMemo(
    () => [
      { value: "YES" as const, label: "Yes" },
      { value: "PARTLY" as const, label: "Partly" },
      { value: "NO" as const, label: "Not this time" },
    ],
    [],
  );

  const submit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      complete.mutate();
    },
    [complete],
  );

  return (
    <div className="w-full space-y-6">
      <div className="pt-4">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-accent-soft text-accent-strong">
          {timeUp ? <CheckCircle2 className="size-7" aria-hidden /> : <Waves className="size-7" aria-hidden />}
        </span>
        <h1 className="mt-4 font-display text-3xl tracking-tight">{timeUp ? "Session complete" : "Wrap up this session"}</h1>
        {/* Reward right away (Atomic Habits ch. 15): show what was just invested before asking anything. */}
        <p className="mt-2 font-display text-xl text-accent-strong">+{Math.max(1, Math.round((s.elapsedSeconds ?? 0) / 60))} min of focused time</p>
        <p className="mt-1 text-[15px] text-muted">{s.intention}</p>
        {timeUp && (
          <div className="mt-3 flex justify-center">
            <Button variant="ghost" size="sm" onClick={onExtend} loading={extending}>
              <Plus /> Keep going for 10 more minutes
            </Button>
          </div>
        )}
      </div>

      {timeUp && <BreakTimer breakSeconds={s.breakSeconds} />}

      <form onSubmit={submit} className="space-y-5 rounded-3xl border border-border bg-surface p-5 text-left">
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Did you reach the outcome?</p>
          <div role="radiogroup" aria-label="Outcome" className="flex flex-wrap gap-2">
            {outcomeOptions.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={outcome === o.value}
                onClick={() => {
                  setOutcome(o.value);
                  if (s.taskId) setMarkDone(o.value === "YES");
                }}
                className={cn(
                  "cursor-pointer rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                  outcome === o.value ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2",
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <RatingChips label="How focused did it feel?" value={quality} onChange={setQuality} low="scattered" high="deeply absorbed" />
        {(outcome === "PARTLY" || outcome === "NO") && <ParkField id="review-park" value={park} onChange={setPark} />}
        {s.taskId && (
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" checked={markDone} onChange={(e) => setMarkDone(e.target.checked)} className="size-4 accent-[var(--accent)]" />
            Mark “{s.taskTitle ?? "the task"}” as done
          </label>
        )}
        <details className="rounded-2xl border border-border" open={!!(note || energy) || undefined}>
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium text-muted hover:text-fg [&::-webkit-details-marker]:hidden">
            Add more (optional) <span className="font-normal">- energy, a note{outcome === "YES" || !outcome ? ", where to pick up" : ""}</span>
          </summary>
          <div className="space-y-5 border-t border-border p-4">
            <RatingChips label="Energy" value={energy} onChange={setEnergy} low="drained" high="energised" />
            <Field label="Note" htmlFor="review-note">
              <Textarea id="review-note" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="What went well? What would you change next time?" />
            </Field>
            {(outcome === "YES" || !outcome) && <ParkField id="review-park" value={park} onChange={setPark} />}
          </div>
        </details>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="accent" loading={complete.isPending}>
            Save & see summary
          </Button>
          {onBack && (
            <Button type="button" variant="ghost" onClick={onBack}>
              Back to the timer
            </Button>
          )}
        </div>
        <Note>{TIMER_NOTE}</Note>
      </form>
    </div>
  );
}
