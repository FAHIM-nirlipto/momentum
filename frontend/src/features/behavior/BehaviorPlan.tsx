import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Archive, ArrowLeft, ArrowRight, Check, HeartHandshake, Pause, Play, Plus, Trash2, Waves, Zap } from "lucide-react";
import { ApiError, errorMessage, http } from "@/lib/api";
import type { BehaviorPlanDetail } from "@/lib/types";
import { clock, minutes, shortDate, timeAgo } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Card, CardHeader, ErrorState, PageHeader, Pill, Segmented, Select, Skeleton } from "@/components/ui/misc";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note, StatTile, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";
import { fetchHabits } from "@/features/habits/habitUi";
import { ActionsCard, Lever, LeversCard, RideTheUrge } from "./behaviorExtras";

type Need = "BOREDOM" | "STRESS" | "FATIGUE" | "LONELINESS" | "AVOIDANCE" | "HABIT" | "CURIOSITY" | "REWARD" | "OTHER";
type TriggerKind = "TIME" | "PLACE" | "EMOTION" | "PEOPLE" | "ACTION" | "DEVICE";
interface Step {
  step: number;
  title: string;
  hint: string;
}

const NEEDS: { value: Need; label: string }[] = [
  { value: "BOREDOM", label: "Boredom" },
  { value: "STRESS", label: "Stress" },
  { value: "FATIGUE", label: "Tiredness" },
  { value: "LONELINESS", label: "Loneliness" },
  { value: "AVOIDANCE", label: "Avoiding something" },
  { value: "HABIT", label: "Autopilot" },
  { value: "CURIOSITY", label: "Curiosity" },
  { value: "REWARD", label: "Wanting a treat" },
  { value: "OTHER", label: "Something else" },
];
const needLabel = (v: string | null | undefined) => NEEDS.find((n) => n.value === v)?.label ?? v ?? "";

const TRIGGER_KINDS: { value: TriggerKind; label: string; example: string }[] = [
  { value: "TIME", label: "Time", example: "after 22:00" },
  { value: "PLACE", label: "Place", example: "in bed" },
  { value: "EMOTION", label: "Feeling", example: "after a stressful call" },
  { value: "PEOPLE", label: "People", example: "when friends are online" },
  { value: "ACTION", label: "After an action", example: "after dinner" },
  { value: "DEVICE", label: "Device", example: "phone notifications" },
];

const SEVERITY = [
  { value: "1", label: "A mild nuisance" },
  { value: "2", label: "Gets in the way often" },
  { value: "3", label: "Takes a heavy toll" },
];

interface PlanForm {
  behavior: string;
  habitId: string;
  whenItHappens: string;
  rewardObtained: string;
  underlyingNeed: string;
  hideCue: string;
  reframe: string;
  frictionUp: string;
  frictionDown: string;
  consequence: string;
  target: string;
  dailyLimitMinutes: string;
  baselineMinutes: string;
  severity: number;
  reviewNote: string;
}

const toForm = (p: BehaviorPlanDetail): PlanForm => ({
  behavior: p.behavior,
  habitId: p.habitId ?? "",
  whenItHappens: p.whenItHappens ?? "",
  rewardObtained: p.rewardObtained ?? "",
  underlyingNeed: p.underlyingNeed ?? "",
  hideCue: p.hideCue ?? "",
  reframe: p.reframe ?? "",
  frictionUp: p.frictionUp ?? "",
  frictionDown: p.frictionDown ?? "",
  consequence: p.consequence ?? "",
  target: p.target ?? "",
  dailyLimitMinutes: p.dailyLimitMinutes === null ? "" : String(p.dailyLimitMinutes),
  baselineMinutes: p.baselineMinutes === null ? "" : String(p.baselineMinutes),
  severity: p.severity,
  reviewNote: p.reviewNote ?? "",
});

const num = (s: string) => (s.trim() === "" ? null : Math.max(0, Math.min(1440, Math.round(Number(s)))));

function toBody(f: PlanForm, step: number) {
  return {
    behavior: f.behavior.trim(),
    habitId: f.habitId || null,
    whenItHappens: f.whenItHappens,
    rewardObtained: f.rewardObtained,
    underlyingNeed: f.underlyingNeed || null,
    hideCue: f.hideCue,
    reframe: f.reframe,
    frictionUp: f.frictionUp,
    frictionDown: f.frictionDown,
    consequence: f.consequence,
    target: f.target,
    dailyLimitMinutes: num(f.dailyLimitMinutes),
    baselineMinutes: num(f.baselineMinutes),
    severity: f.severity,
    step,
    reviewNote: f.reviewNote,
  };
}

function SupportCard({ message }: { message: string }) {
  return (
    <Card className="flex gap-4 border-info/40 bg-info-soft p-5" role="note">
      <HeartHandshake className="mt-0.5 size-6 shrink-0 text-info" aria-hidden />
      <div className="space-y-1">
        <p className="font-semibold text-fg">You don't have to do this alone</p>
        <p className="text-sm text-fg">{message}</p>
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ new plan

function NewPlan({ habitParam }: { habitParam: string | null }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const habits = useQuery({ queryKey: ["habits"], queryFn: fetchHabits });
  const steps = useQuery({ queryKey: ["behavior", "steps"], queryFn: () => http.get<Step[]>("/behavior/steps"), staleTime: Infinity });
  const [behavior, setBehavior] = useState("");
  const [habitId, setHabitId] = useState(habitParam ?? "");
  const [severity, setSeverity] = useState("2");
  const [baseline, setBaseline] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [prefilled, setPrefilled] = useState(false);

  const reduceHabits = (habits.data?.habits ?? []).filter((h) => h.kind === "REDUCE");

  useEffect(() => {
    if (prefilled || !habitParam || !habits.data) return;
    const h = habits.data.habits.find((x) => x.id === habitParam);
    if (h) setBehavior((b) => b || h.currentBehavior || h.title);
    setPrefilled(true);
  }, [habitParam, habits.data, prefilled]);

  async function start() {
    if (!behavior.trim()) {
      setErrors({ behavior: "Describe the behaviour in a few words." });
      return;
    }
    setSaving(true);
    try {
      const p = await http.post<BehaviorPlanDetail>("/behavior/plans", {
        behavior: behavior.trim(),
        habitId: habitId || null,
        severity: Number(severity),
        baselineMinutes: num(baseline),
        step: 2,
      });
      qc.setQueryData(["behavior", "plan", p.id], p);
      void qc.invalidateQueries({ queryKey: ["behavior", "plans"] });
      void qc.invalidateQueries({ queryKey: ["habits"] });
      if (habitId) void qc.invalidateQueries({ queryKey: ["habit", habitId] });
      toast.success("Plan started. Next: notice your triggers.");
      nav(`/behavior/${p.id}`, { replace: true });
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link to="/behavior">
          <ArrowLeft aria-hidden /> Behaviour plans
        </Link>
      </Button>
      <PageHeader
        eyebrow="New behaviour plan"
        title="Step 1: Name the behaviour"
        description="Describe it plainly, the way you'd tell a friend. Nothing here is a judgement about you."
      />
      <Card className="space-y-5 p-5">
        <Field label="The behaviour" htmlFor="b-beh" error={errors.behavior} hint="e.g. Scrolling short videos in bed for hours">
          <Input id="b-beh" maxLength={200} value={behavior} onChange={(e) => setBehavior(e.target.value)} aria-invalid={!!errors.behavior} autoFocus />
        </Field>
        <Field
          label="Linked habit (optional)"
          htmlFor="b-habit"
          error={errors.habitId}
          hint="Linking a 'reduce' habit lets slips you record here show up in that habit's history."
        >
          <Select id="b-habit" value={habitId} onChange={(e) => setHabitId(e.target.value)}>
            <option value="">No linked habit</option>
            {reduceHabits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.title}
              </option>
            ))}
          </Select>
        </Field>
        <div className="space-y-1.5">
          <p className="text-sm font-medium">How much is it affecting you right now?</p>
          <Segmented label="Severity" size="sm" value={severity} onChange={setSeverity} options={SEVERITY} />
          <p className="text-[13px] text-muted">An honest answer helps the app suggest the right kind of support.</p>
        </div>
        <Field label="Roughly how many minutes a day today? (optional)" htmlFor="b-base" error={errors.baselineMinutes} hint="Your starting point, so you can see change later.">
          <Input id="b-base" type="number" min={0} max={1440} inputMode="numeric" value={baseline} onChange={(e) => setBaseline(e.target.value)} />
        </Field>
        <div className="flex justify-end border-t border-border pt-4">
          <Button variant="accent" loading={saving} onClick={start}>
            Start plan <ArrowRight aria-hidden />
          </Button>
        </div>
      </Card>
      {steps.data && (
        <Card className="p-5">
          <p className="text-sm font-semibold">The nine steps</p>
          <ol className="mt-3 space-y-2 text-sm">
            {steps.data.map((s) => (
              <li key={s.step} className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold">{s.step}</span>
                <span>
                  <span className="font-medium">{s.title}</span> <span className="text-muted">- {s.hint}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      )}
      <Note>A self-help tool, not therapy. If this feels out of your control, a doctor or counsellor can help.</Note>
    </div>
  );
}

// ------------------------------------------------------------------ urge / slip sheet

function EventDialog({
  plan,
  open,
  onOpenChange,
  ride,
}: {
  plan: BehaviorPlanDetail;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Open with the 90-second "ride the urge" timer already running. */
  ride: boolean;
}) {
  const qc = useQueryClient();
  const [resisted, setResisted] = useState<"yes" | "no">("yes");
  const [mins, setMins] = useState("");
  const [triggerId, setTriggerId] = useState("");
  const [replacementId, setReplacementId] = useState("");
  const [helped, setHelped] = useState<"yes" | "no">("yes");
  const [feeling, setFeeling] = useState("");
  const [note, setNote] = useState("");
  const [rideStart, setRideStart] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setResisted("yes");
      setMins("");
      setTriggerId("");
      setReplacementId("");
      setHelped("yes");
      setFeeling("");
      setNote("");
      setRideStart(ride ? Date.now() : null);
    }
  }, [open, ride]);

  const save = useAction(
    (o: { resisted?: boolean }) => {
      const r = o.resisted ?? resisted === "yes";
      return http.post<BehaviorPlanDetail>(`/behavior/plans/${plan.id}/events`, {
        resisted: r,
        minutes: r ? 0 : (num(mins) ?? 0),
        triggerId: triggerId || null,
        replacementId: replacementId || null,
        helped: replacementId ? helped === "yes" : null,
        feeling: feeling || null,
        note: note.trim() || null,
      });
    },
    {
      invalidate: [["behavior", "plans"], ["habits"], ["dashboard"]],
      success: (d) => d.message,
      onSuccess: (d) => {
        qc.setQueryData(["behavior", "plan", plan.id], d);
        if (plan.habitId) void qc.invalidateQueries({ queryKey: ["habit", plan.habitId] });
        onOpenChange(false);
      },
    },
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>Log an urge or slip</DialogTitle>
          <DialogDescription>Quick and private. Every entry - either way - teaches you something about your triggers.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 overflow-y-auto px-5 pb-5">
          {rideStart !== null ? (
            <RideTheUrge
              startedAt={rideStart}
              busy={save.isPending}
              onPassed={() => save.mutate({ resisted: true })}
              onGaveIn={() => save.mutate({ resisted: false })}
              onStop={() => setRideStart(null)}
            />
          ) : (
            <>
              <button
                type="button"
                onClick={() => setRideStart(Date.now())}
                className="flex w-full cursor-pointer items-center gap-3 rounded-2xl bg-info-soft px-4 py-3 text-left text-sm transition-colors hover:bg-info-soft/70 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Waves className="size-5 shrink-0 text-info" aria-hidden />
                <span className="min-w-0">
                  <span className="block font-semibold text-fg">Feeling the urge right now? Ride it out for 90 seconds</span>
                  <span className="block text-[13px] text-muted">A calm breathing timer while the wave peaks and fades.</span>
                </span>
              </button>
              <Segmented
                label="What happened"
                value={resisted}
                onChange={setResisted}
                options={[
                  { value: "yes", label: "I let the urge pass" },
                  { value: "no", label: "I slipped" },
                ]}
              />
            </>
          )}
          {rideStart === null && resisted === "no" && (
            <Field label="About how many minutes?" htmlFor="ev-min">
              <Input id="ev-min" type="number" inputMode="numeric" min={0} max={1440} value={mins} onChange={(e) => setMins(e.target.value)} />
            </Field>
          )}
          <Field label="What set it off?" htmlFor="ev-trig" hint={plan.triggers.length === 0 ? "Add triggers in step 2 to pick them here." : undefined}>
            <Select id="ev-trig" value={triggerId} onChange={(e) => setTriggerId(e.target.value)}>
              <option value="">Not sure</option>
              {plan.triggers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.description}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Did you try a replacement?" htmlFor="ev-rep" hint={plan.replacements.length === 0 ? "Add replacements in step 7." : undefined}>
            <Select id="ev-rep" value={replacementId} onChange={(e) => setReplacementId(e.target.value)}>
              <option value="">No</option>
              {plan.replacements.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.description}
                </option>
              ))}
            </Select>
          </Field>
          {replacementId && (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Did it help?</p>
              <Segmented label="Did it help" size="sm" value={helped} onChange={setHelped} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "Not this time" }]} />
            </div>
          )}
          <Field label="How were you feeling?" htmlFor="ev-feel">
            <Select id="ev-feel" value={feeling} onChange={(e) => setFeeling(e.target.value)}>
              <option value="">Skip</option>
              {NEEDS.map((n) => (
                <option key={n.value} value={n.value}>
                  {n.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Note (optional)" htmlFor="ev-note">
            <Textarea id="ev-note" maxLength={500} className="min-h-20" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {rideStart === null && (
            <div className="flex justify-end">
              <Button variant="accent" loading={save.isPending} onClick={() => save.mutate({})}>
                Save
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ insights

function Insights({ plan }: { plan: BehaviorPlanDetail }) {
  const i = plan.insights;
  if (i.events === 0)
    return (
      <Card className="p-5">
        <p className="font-semibold">Insights</p>
        <p className="mt-1 text-sm text-muted">Log a few urges or slips and patterns - times, feelings, what helps - will appear here.</p>
      </Card>
    );
  return (
    <section className="space-y-4">
      <h2 className="text-[15px] font-semibold">Insights (last 30 days)</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Urges let pass" value={i.resisted} hint={i.resistRate === null ? undefined : `${i.resistRate}% of urges`} />
        <StatTile label="Slips" value={i.slips} />
        <StatTile label="Average slip" value={minutes(i.avgSlipMinutes)} />
        <StatTile label="Best replacement" value={<span className="text-base">{i.bestReplacement?.description ?? "-"}</span>} hint={i.bestReplacement ? `helped ${i.bestReplacement.helpedCount} of ${i.bestReplacement.triedCount} times` : "try one when an urge comes"} />
      </div>
      <Card>
        <CardHeader title="Minutes per day" description="Last 14 days" />
        <div className="h-56 p-3 pt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={i.dailyMinutes} margin={{ left: -20, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={(d: string) => shortDate(d)} minTickGap={16} {...chartAxis} />
              <YAxis allowDecimals={false} {...chartAxis} />
              <Tooltip {...chartTooltip} labelFormatter={(d) => shortDate(String(d))} />
              <Bar dataKey="minutes" name="Minutes" fill={chart(2)} radius={[6, 6, 0, 0]} />
              {plan.baselineMinutes !== null && (
                <ReferenceLine y={plan.baselineMinutes} stroke="var(--muted)" strokeDasharray="4 4" label={{ value: "start", fill: "var(--muted)", fontSize: 11, position: "insideTopRight" }} />
              )}
              {plan.dailyLimitMinutes !== null && (
                <ReferenceLine y={plan.dailyLimitMinutes} stroke={chart(0)} strokeDasharray="4 4" label={{ value: "limit", fill: "var(--muted)", fontSize: 11, position: "insideTopLeft" }} />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <p className="text-sm font-semibold">Most common hours</p>
          {i.byHour.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No data yet.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {i.byHour.map((h) => (
                <li key={h.hour} className="flex justify-between">
                  <span>
                    {String(h.hour).padStart(2, "0")}:00 - {String((h.hour + 1) % 24).padStart(2, "0")}:00
                  </span>
                  <span className="tabular text-muted">{h.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <p className="text-sm font-semibold">Feelings before it</p>
          {i.byFeeling.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Add a feeling when you log to see patterns.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {i.byFeeling.map((f) => (
                <li key={f.feeling} className="flex justify-between">
                  <span>{needLabel(f.feeling)}</span>
                  <span className="tabular text-muted">{f.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Note>All of this comes only from what you recorded. Hours use the time you logged the entry.</Note>
    </section>
  );
}

// ------------------------------------------------------------------ existing plan

function PlanEditor({ id }: { id: string }) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const q = useQuery({ queryKey: ["behavior", "plan", id], queryFn: () => http.get<BehaviorPlanDetail>(`/behavior/plans/${id}`) });
  const habits = useQuery({ queryKey: ["habits"], queryFn: fetchHabits });
  const [f, setF] = useState<PlanForm | null>(null);
  const [view, setView] = useState(1);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [ride, setRide] = useState(false);
  const openEvent = (withTimer: boolean) => {
    setRide(withTimer);
    setEventOpen(true);
  };
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [tKind, setTKind] = useState<TriggerKind>("TIME");
  const [tDesc, setTDesc] = useState("");
  const [rDesc, setRDesc] = useState("");

  useEffect(() => {
    if (q.data && loadedId !== q.data.id) {
      setF(toForm(q.data));
      setView(q.data.step);
      setLoadedId(q.data.id);
    }
  }, [q.data, loadedId]);

  const put = (d: BehaviorPlanDetail) => {
    qc.setQueryData(["behavior", "plan", id], d);
    void qc.invalidateQueries({ queryKey: ["behavior", "plans"] });
  };
  const addTrigger = useAction(() => http.post<BehaviorPlanDetail>(`/behavior/plans/${id}/triggers`, { kind: tKind, description: tDesc.trim() }), {
    onSuccess: (d) => {
      put(d);
      setTDesc("");
    },
  });
  const delTrigger = useAction((tid: string) => http.del<BehaviorPlanDetail>(`/behavior/triggers/${tid}`), { onSuccess: put });
  const addRep = useAction(() => http.post<BehaviorPlanDetail>(`/behavior/plans/${id}/replacements`, { description: rDesc.trim() }), {
    onSuccess: (d) => {
      put(d);
      setRDesc("");
    },
  });
  const delRep = useAction((rid: string) => http.del<BehaviorPlanDetail>(`/behavior/replacements/${rid}`), { onSuccess: put });
  const setStatus = useAction((s: "ACTIVE" | "PAUSED" | "ARCHIVED") => http.post<BehaviorPlanDetail>(`/behavior/plans/${id}/status`, { status: s }), {
    invalidate: [["habits"]],
    success: (d) => (d.status === "ARCHIVED" ? "Plan archived" : d.status === "PAUSED" ? "Plan paused" : "Plan resumed"),
    onSuccess: (d) => {
      put(d);
      if (d.status === "ARCHIVED") nav("/behavior");
    },
  });

  if (q.isLoading || (q.data && !f))
    return (
      <div className="space-y-4">
        <Skeleton className="h-16" />
        <Skeleton className="h-80" />
      </div>
    );
  if (q.isError || !q.data || !f) return <ErrorState onRetry={() => q.refetch()} />;
  const p = q.data;
  const form = f;
  const steps = p.steps;
  const cur = steps.find((s) => s.step === view) ?? steps[0]!;
  const set = <K extends keyof PlanForm>(k: K, v: PlanForm[K]) => setF((s) => (s ? { ...s, [k]: v } : s));
  const reduceHabits = (habits.data?.habits ?? []).filter((h) => h.kind === "REDUCE");

  async function save(goTo: number | null) {
    if (!form.behavior.trim()) {
      setErrors({ behavior: "Describe the behaviour in a few words." });
      setView(1);
      return;
    }
    const nextStep = Math.min(9, Math.max(p.step, goTo ?? view));
    setSaving(true);
    try {
      const d = await http.put<BehaviorPlanDetail>(`/behavior/plans/${id}`, toBody(form, nextStep));
      put(d);
      void qc.invalidateQueries({ queryKey: ["habits"] });
      setErrors({});
      if (goTo !== null) setView(goTo);
      else toast.success("Plan saved");
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link to="/behavior">
          <ArrowLeft aria-hidden /> Behaviour plans
        </Link>
      </Button>
      <PageHeader
        eyebrow={`Behaviour plan - step ${p.step} of 9`}
        title={p.behavior}
        description={p.target ? `Aim: ${p.target}` : undefined}
        actions={
          <>
            <Button variant="accent" onClick={() => openEvent(false)}>
              <Zap aria-hidden /> Log an urge or slip
            </Button>
            <Button variant="outline" onClick={() => openEvent(true)}>
              <Waves aria-hidden /> Ride the urge
            </Button>
            {p.status === "ACTIVE" ? (
              <Button variant="outline" size="sm" loading={setStatus.isPending} onClick={() => setStatus.mutate("PAUSED")}>
                <Pause aria-hidden /> Pause
              </Button>
            ) : (
              <Button variant="outline" size="sm" loading={setStatus.isPending} onClick={() => setStatus.mutate("ACTIVE")}>
                <Play aria-hidden /> Resume
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => setConfirmArchive(true)}>
              <Archive aria-hidden /> Archive
            </Button>
          </>
        }
      />

      {p.supportSuggested && p.supportMessage && <SupportCard message={p.supportMessage} />}

      <div className="flex flex-wrap gap-2">
        {p.habitTitle && p.habitId && (
          <Link to={`/habits/${p.habitId}`}>
            <Pill className="bg-accent-soft text-accent-strong">Habit: {p.habitTitle}</Pill>
          </Link>
        )}
        {p.status === "PAUSED" && <Pill className="bg-warning-soft text-warning">paused</Pill>}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_1fr]">
        <ol className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible" aria-label="Plan steps">
          {steps.map((s) => (
            <li key={s.step} className="shrink-0">
              <button
                type="button"
                onClick={() => setView(s.step)}
                aria-current={view === s.step ? "step" : undefined}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-2 rounded-2xl px-3 py-2 text-left text-sm transition-colors",
                  view === s.step ? "bg-accent text-accent-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    view === s.step ? "bg-accent-fg/20" : s.step < p.step ? "bg-success-soft text-success" : "bg-surface-2",
                  )}
                >
                  {s.step < p.step ? <Check className="size-3.5" aria-hidden /> : s.step}
                </span>
                <span className="whitespace-nowrap lg:whitespace-normal">{s.title}</span>
              </button>
            </li>
          ))}
        </ol>

        <Card className="space-y-5 p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-accent-strong">Step {cur.step}</p>
            <h2 className="mt-1 text-lg font-semibold">{cur.title}</h2>
            <p className="text-sm text-muted">{cur.hint}</p>
          </div>

          {view === 1 && (
            <>
              <Field label="The behaviour" htmlFor="p-beh" error={errors.behavior}>
                <Input id="p-beh" maxLength={200} value={form.behavior} onChange={(e) => set("behavior", e.target.value)} />
              </Field>
              <Field label="Linked habit (optional)" htmlFor="p-habit" error={errors.habitId} hint="Slips logged here also appear in the linked habit's history.">
                <Select id="p-habit" value={form.habitId} onChange={(e) => set("habitId", e.target.value)}>
                  <option value="">No linked habit</option>
                  {reduceHabits.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.title}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="space-y-1.5">
                <p className="text-sm font-medium">How much is it affecting you?</p>
                <Segmented label="Severity" size="sm" value={String(form.severity)} onChange={(v) => set("severity", Number(v))} options={SEVERITY} />
              </div>
              <Field label="Minutes a day when you started (optional)" htmlFor="p-base" error={errors.baselineMinutes}>
                <Input id="p-base" type="number" min={0} max={1440} inputMode="numeric" value={form.baselineMinutes} onChange={(e) => set("baselineMinutes", e.target.value)} />
              </Field>
            </>
          )}

          {view === 2 && (
            <>
              <Field label="In general, when does it happen?" htmlFor="p-when" error={errors.whenItHappens}>
                <Textarea id="p-when" maxLength={300} className="min-h-20" value={form.whenItHappens} onChange={(e) => set("whenItHappens", e.target.value)} />
              </Field>
              <div className="space-y-2">
                <p className="text-sm font-medium">Specific triggers</p>
                {p.triggers.length === 0 ? (
                  <p className="text-sm text-muted">None yet. Add the moments that tend to start it.</p>
                ) : (
                  <ul className="space-y-2">
                    {p.triggers.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-2 rounded-2xl bg-surface-2 px-3 py-2 text-sm">
                        <span className="min-w-0">
                          <span className="text-xs text-muted">{TRIGGER_KINDS.find((k) => k.value === t.kind)?.label ?? t.kind}</span>
                          <span className="block">{t.description}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          {t.uses > 0 && <span className="text-xs text-muted">{t.uses}x</span>}
                          <Button size="icon-sm" variant="ghost" aria-label={`Remove trigger ${t.description}`} disabled={delTrigger.isPending} onClick={() => delTrigger.mutate(t.id)}>
                            <Trash2 aria-hidden />
                          </Button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <form
                  className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr_auto]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (tDesc.trim()) addTrigger.mutate();
                  }}
                >
                  <Select aria-label="Trigger type" value={tKind} onChange={(e) => setTKind(e.target.value as TriggerKind)}>
                    {TRIGGER_KINDS.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </Select>
                  <Input
                    aria-label="Trigger description"
                    maxLength={200}
                    placeholder={`e.g. ${TRIGGER_KINDS.find((k) => k.value === tKind)?.example}`}
                    value={tDesc}
                    onChange={(e) => setTDesc(e.target.value)}
                  />
                  <Button type="submit" variant="outline" loading={addTrigger.isPending} disabled={!tDesc.trim()}>
                    <Plus aria-hidden /> Add
                  </Button>
                </form>
              </div>
              <Lever title="Hide the cue">
                <Field
                  label="How could you see these triggers less often?"
                  htmlFor="p-hide"
                  error={errors.hideCue}
                  hint="Out of sight, out of mind: turn off the notifications, move the app into a folder, keep the console in a cupboard."
                >
                  <Textarea id="p-hide" maxLength={1000} className="min-h-20" value={form.hideCue} onChange={(e) => set("hideCue", e.target.value)} />
                </Field>
              </Lever>
            </>
          )}

          {view === 3 && (
            <Field label="What does it give you in the moment?" htmlFor="p-rew" error={errors.rewardObtained} hint="Relief, distraction, connection, a break... There's always a reason - it's useful to name it.">
              <Textarea id="p-rew" maxLength={300} className="min-h-24" value={form.rewardObtained} onChange={(e) => set("rewardObtained", e.target.value)} />
            </Field>
          )}

          {view === 4 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Which need is it mostly meeting?</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Underlying need">
                {NEEDS.map((n) => (
                  <button
                    key={n.value}
                    type="button"
                    role="radio"
                    aria-checked={form.underlyingNeed === n.value}
                    onClick={() => set("underlyingNeed", form.underlyingNeed === n.value ? "" : n.value)}
                    className={cn(
                      "cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                      form.underlyingNeed === n.value ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted hover:text-fg",
                    )}
                  >
                    {n.label}
                  </button>
                ))}
              </div>
              <p className="text-[13px] text-muted">A replacement works best when it meets the same need in a kinder way.</p>
              {errors.underlyingNeed && (
                <p role="alert" className="text-[13px] text-danger">
                  {errors.underlyingNeed}
                </p>
              )}
              <Lever title="Reframe it" className="pt-3">
                <Field
                  label="What does it cost you, honestly?"
                  htmlFor="p-reframe"
                  error={errors.reframe}
                  hint="Put the downside next to the pull, in your own words - e.g. 'An hour of scrolling means a foggy, rushed morning.' Not to feel bad, just to see it clearly."
                >
                  <Textarea id="p-reframe" maxLength={1000} className="min-h-20" value={form.reframe} onChange={(e) => set("reframe", e.target.value)} />
                </Field>
              </Lever>
            </div>
          )}

          {view === 5 && (
            <Lever title="Make the better option easier">
              <Field
                label="How will you make the better option easier?"
                htmlFor="p-down"
                error={errors.frictionDown}
                hint="Put it within reach: a book on the pillow, a playlist ready, a walking route picked."
              >
                <Textarea id="p-down" maxLength={1000} className="min-h-28" value={form.frictionDown} onChange={(e) => set("frictionDown", e.target.value)} />
              </Field>
            </Lever>
          )}

          {view === 6 && (
            <>
              <Lever title="Make it harder">
                <Field
                  label="How will you make the behaviour harder?"
                  htmlFor="p-up"
                  error={errors.frictionUp}
                  hint="A few seconds of extra effort is often enough: log out, remove the shortcut, charge the phone in another room."
                >
                  <Textarea id="p-up" maxLength={1000} className="min-h-28" value={form.frictionUp} onChange={(e) => set("frictionUp", e.target.value)} />
                </Field>
              </Lever>
              <p className="text-[13px] text-muted">
                Tip: one-time actions (below the steps) do this once and keep working - tick them off as you go.
              </p>
              <Lever title="Add a consequence (optional)">
                <Field
                  label="What would make a slip a little less satisfying in the moment?"
                  htmlFor="p-cons"
                  error={errors.consequence}
                  hint="Something light and kind: tell a friend you trust about your aim and check in weekly, or agree that a slip means a short walk first. Only if it helps you."
                >
                  <Textarea id="p-cons" maxLength={1000} className="min-h-20" value={form.consequence} onChange={(e) => set("consequence", e.target.value)} />
                </Field>
              </Lever>
            </>
          )}

          {view === 7 && (
            <>
              <div className="space-y-2">
                <p className="text-sm font-medium">Replacement actions</p>
                <p className="text-[13px] text-muted">Small things you can do instead when the urge comes. Log whether they helped to find what works.</p>
                {p.replacements.length > 0 && (
                  <ul className="space-y-2">
                    {p.replacements.map((r) => (
                      <li key={r.id} className="flex items-center justify-between gap-2 rounded-2xl bg-surface-2 px-3 py-2 text-sm">
                        <span className="min-w-0">
                          {r.description}
                          <span className="block text-xs text-muted">
                            tried {r.triedCount}x - helped {r.helpedCount}x
                          </span>
                        </span>
                        <Button size="icon-sm" variant="ghost" aria-label={`Remove replacement ${r.description}`} disabled={delRep.isPending} onClick={() => delRep.mutate(r.id)}>
                          <Trash2 aria-hidden />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (rDesc.trim()) addRep.mutate();
                  }}
                >
                  <Input aria-label="New replacement" maxLength={200} placeholder="e.g. Read two pages of a novel" value={rDesc} onChange={(e) => setRDesc(e.target.value)} />
                  <Button type="submit" variant="outline" loading={addRep.isPending} disabled={!rDesc.trim()}>
                    <Plus aria-hidden /> Add
                  </Button>
                </form>
              </div>
              <Field label="Your aim" htmlFor="p-target" error={errors.target} hint="Realistic beats perfect, e.g. 'under 30 minutes, nothing after 23:00'.">
                <Input id="p-target" maxLength={200} value={form.target} onChange={(e) => set("target", e.target.value)} />
              </Field>
              <Field label="Daily limit in minutes (optional)" htmlFor="p-limit" error={errors.dailyLimitMinutes}>
                <Input id="p-limit" type="number" min={0} max={1440} inputMode="numeric" value={form.dailyLimitMinutes} onChange={(e) => set("dailyLimitMinutes", e.target.value)} />
              </Field>
            </>
          )}

          {view === 8 && (
            <div className="space-y-3">
              <p className="text-sm text-muted">Look at the insights below and your recent entries. What happened before slips? Which replacement helped?</p>
              {p.events.length === 0 ? (
                <div className="rounded-2xl bg-surface-2 p-4 text-sm">
                  Nothing logged yet.{" "}
                  <button type="button" className="cursor-pointer font-semibold text-accent-strong hover:underline" onClick={() => openEvent(false)}>
                    Log an urge or slip
                  </button>{" "}
                  the next time it comes up.
                </div>
              ) : (
                <ul className="max-h-80 space-y-2 overflow-y-auto">
                  {p.events.slice(0, 20).map((e) => (
                    <li key={e.id} className="rounded-2xl bg-surface-2 px-3 py-2 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={cn("font-medium", e.resisted ? "text-success" : "text-fg")}>
                          {e.resisted ? "Let the urge pass" : `Slip - ${minutes(e.minutes)}`}
                        </span>
                        <span className="text-xs text-muted">
                          {timeAgo(e.occurredAt)} at {clock(e.occurredAt)}
                        </span>
                      </div>
                      <p className="text-xs text-muted">
                        {[e.trigger && `Trigger: ${e.trigger}`, e.feeling && `Feeling: ${needLabel(e.feeling)}`, e.replacement && `Tried: ${e.replacement}`]
                          .filter(Boolean)
                          .join(" - ")}
                      </p>
                      {e.note && <p className="mt-1">{e.note}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {view === 9 && (
            <>
              <Field label="What will you keep, and what will you change?" htmlFor="p-review" error={errors.reviewNote} hint="Adjusting the plan is part of the process, not a sign it failed.">
                <Textarea id="p-review" maxLength={1000} className="min-h-28" value={form.reviewNote} onChange={(e) => set("reviewNote", e.target.value)} />
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Your aim" htmlFor="p-target9" error={errors.target}>
                  <Input id="p-target9" maxLength={200} value={form.target} onChange={(e) => set("target", e.target.value)} />
                </Field>
                <Field label="Daily limit (minutes)" htmlFor="p-limit9" error={errors.dailyLimitMinutes}>
                  <Input id="p-limit9" type="number" min={0} max={1440} inputMode="numeric" value={form.dailyLimitMinutes} onChange={(e) => set("dailyLimitMinutes", e.target.value)} />
                </Field>
              </div>
              <p className="text-[13px] text-muted">You can revisit any step - triggers, friction or replacements - from the list of steps.</p>
            </>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <Button variant="ghost" disabled={view === 1} onClick={() => setView((v) => Math.max(1, v - 1))}>
              <ArrowLeft aria-hidden /> Back
            </Button>
            <div className="flex flex-wrap gap-2">
              {view < 9 ? (
                <Button variant="accent" loading={saving} onClick={() => save(view + 1)}>
                  Save and continue <ArrowRight aria-hidden />
                </Button>
              ) : (
                <Button variant="accent" loading={saving} onClick={() => save(null)}>
                  <Check aria-hidden /> Save plan
                </Button>
              )}
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ActionsCard plan={p} />
        <LeversCard plan={p} onOpenStep={setView} />
      </div>

      <Insights plan={p} />

      <Note>
        A self-help tool, not therapy or a diagnosis. If you feel you can't control this, or it's harming your health, work or relationships, please consider
        talking to a doctor, counsellor or a support service you trust.
      </Note>

      <EventDialog plan={p} open={eventOpen} onOpenChange={setEventOpen} ride={ride} />
      <ConfirmDialog
        open={confirmArchive}
        onOpenChange={setConfirmArchive}
        title="Archive this plan?"
        description="It will be hidden from your list. Your logged urges and slips are kept."
        confirmLabel="Archive"
        loading={setStatus.isPending}
        onConfirm={() => setStatus.mutate("ARCHIVED")}
      />
    </div>
  );
}

export default function BehaviorPlan() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  if (!id) return <NewPlan habitParam={sp.get("habit")} />;
  return <PlanEditor key={id} id={id} />;
}
