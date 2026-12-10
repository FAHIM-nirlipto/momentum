import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiError, errorMessage, http } from "@/lib/api";
import type { Goal, GoalCategory, GoalDetail, GoalLevel, GoalList } from "@/lib/types";
import { useAction } from "@/lib/hooks";
import { LEVEL_LABELS, label, shortDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Segmented, Select, Switch } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const LEVELS: GoalLevel[] = ["VISION", "LONG_TERM", "YEARLY", "QUARTERLY", "MONTHLY", "WEEKLY"];
export const CATEGORIES: GoalCategory[] = ["CAREER", "LEARNING", "HEALTH", "RELATIONSHIPS", "FINANCE", "SPIRITUAL", "PERSONAL", "OTHER"];
export const levelRank = (l: GoalLevel) => LEVELS.indexOf(l);
/** The next smaller level (used when adding a sub-goal). */
export const childLevel = (l: GoalLevel): GoalLevel => LEVELS[Math.min(LEVELS.length - 1, levelRank(l) + 1)]!;

/** "20 days left" / "Target was 3 Dec" (no blame, just the date). */
export function daysLeftText(g: Pick<Goal, "daysLeft" | "targetDate" | "status">): string | null {
  if (g.status === "COMPLETED" || g.daysLeft === null || !g.targetDate) return null;
  if (g.daysLeft > 1) return `${g.daysLeft} days left`;
  if (g.daysLeft === 1) return "1 day left";
  if (g.daysLeft === 0) return "Target is today";
  return `Target was ${shortDate(g.targetDate)}`;
}

const LEVEL_HINTS: Record<GoalLevel, string> = {
  VISION: "Who you want to become - the direction, not a deadline.",
  LONG_TERM: "Something that takes years (e.g. a career change).",
  YEARLY: "What this year should bring.",
  QUARTERLY: "A focused 3-month objective.",
  MONTHLY: "A concrete result for this month.",
  WEEKLY: "One outcome you can finish this week.",
};

export type Motivation = "OWN" | "MIXED" | "EXTERNAL";
export const MOTIVATION_LABELS: Record<Motivation, string> = {
  OWN: "Yes, it's mine",
  MIXED: "Partly",
  EXTERNAL: "Mostly for others",
};

export interface GoalRequest {
  parentId: string | null;
  level: GoalLevel;
  title: string;
  description: string | null;
  why: string | null;
  successCriteria: string | null;
  obstacle: string | null;
  ifThenPlan: string | null;
  motivationType: Motivation | null;
  category: GoalCategory;
  priority: number;
  difficulty: number;
  startDate: string | null;
  targetDate: string | null;
  estimatedHours: number | null;
  manualProgress: number | null;
}

interface FormState {
  parentId: string;
  level: GoalLevel;
  title: string;
  description: string;
  why: string;
  successCriteria: string;
  obstacle: string;
  ifThenPlan: string;
  motivationType: Motivation | "";
  category: GoalCategory;
  priority: string;
  difficulty: string;
  startDate: string;
  targetDate: string;
  estimatedHours: string;
  manualOn: boolean;
  manualProgress: string;
}

function initialState(goal?: Goal | null, defaults?: { parentId?: string; level?: GoalLevel }): FormState {
  return {
    parentId: goal?.parentId ?? defaults?.parentId ?? "",
    level: goal?.level ?? defaults?.level ?? "YEARLY",
    title: goal?.title ?? "",
    description: goal?.description ?? "",
    why: goal?.why ?? "",
    successCriteria: goal?.successCriteria ?? "",
    obstacle: goal?.obstacle ?? "",
    ifThenPlan: goal?.ifThenPlan ?? "",
    motivationType: goal?.motivationType ?? "",
    category: goal?.category ?? "PERSONAL",
    priority: String(goal?.priority ?? 2),
    difficulty: String(goal?.difficulty ?? 3),
    startDate: goal?.startDate ?? "",
    targetDate: goal?.targetDate ?? "",
    estimatedHours: goal?.estimatedHours != null ? String(goal.estimatedHours) : "",
    manualOn: goal?.manualProgress != null,
    manualProgress: goal?.manualProgress != null ? String(goal.manualProgress) : "0",
  };
}

/**
 * Create or edit a goal. Creates via POST /goals, edits via PUT /goals/{id}. The server validates the hierarchy
 * (parent must be a bigger level, no loops) - its field errors are shown next to the inputs.
 */
export function GoalForm({
  goal,
  defaultParentId,
  defaultLevel,
  onSaved,
  onCancel,
}: {
  goal?: Goal | null;
  defaultParentId?: string;
  defaultLevel?: GoalLevel;
  onSaved?: (g: GoalDetail) => void;
  onCancel?: () => void;
}) {
  const goals = useQuery({ queryKey: ["goals"], queryFn: () => http.get<GoalList>("/goals") });
  // initial values are taken once on mount (the dialog mounts the form fresh each time it opens)
  const [f, setF] = useState<FormState>(() => initialState(goal, { parentId: defaultParentId, level: defaultLevel }));

  const parents = useMemo(
    () =>
      (goals.data?.goals ?? []).filter(
        (g) => g.id !== goal?.id && levelRank(g.level) < levelRank(f.level) && g.status !== "ARCHIVED" && g.status !== "DROPPED",
      ),
    [goals.data, goal?.id, f.level],
  );

  // drop a parent that no longer fits after the level changes
  useEffect(() => {
    if (f.parentId && goals.data && !parents.some((p) => p.id === f.parentId)) setF((s) => ({ ...s, parentId: "" }));
  }, [parents, f.parentId, goals.data]);

  const save = useAction(
    () => {
      const body: GoalRequest = {
        parentId: f.parentId || null,
        level: f.level,
        title: f.title.trim(),
        description: f.description.trim() || null,
        why: f.why.trim() || null,
        successCriteria: f.successCriteria.trim() || null,
        obstacle: f.obstacle.trim() || null,
        ifThenPlan: f.ifThenPlan.trim() || null,
        motivationType: f.motivationType || null,
        category: f.category,
        priority: Number(f.priority),
        difficulty: Number(f.difficulty),
        startDate: f.startDate || null,
        targetDate: f.targetDate || null,
        estimatedHours: f.estimatedHours ? Number(f.estimatedHours) : null,
        manualProgress: f.manualOn ? Math.max(0, Math.min(100, Math.round(Number(f.manualProgress) || 0))) : null,
      };
      return goal ? http.put<GoalDetail>(`/goals/${goal.id}`, body) : http.post<GoalDetail>("/goals", body);
    },
    {
      invalidate: [["goals"], ["goal"], ["dashboard"]],
      success: goal ? "Goal updated" : "Goal created",
      onSuccess: (g) => onSaved?.(g),
    },
  );
  const errs = save.error instanceof ApiError ? save.error.fields : {};
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <Field label="What do you want to achieve?" htmlFor="gf-title" error={errs.title}>
        <Input id="gf-title" autoFocus={!goal} required maxLength={160} value={f.title} onChange={(e) => set("title", e.target.value)} aria-invalid={!!errs.title} placeholder="e.g. Run a 10 km race" />
      </Field>

      <Field label="Level" htmlFor="gf-level" error={errs.level} hint={LEVEL_HINTS[f.level]}>
        <Select id="gf-level" value={f.level} onChange={(e) => set("level", e.target.value as GoalLevel)}>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {LEVEL_LABELS[l]}
            </option>
          ))}
        </Select>
      </Field>

      {f.level !== "VISION" && (
        <Field
          label="Part of (optional)"
          htmlFor="gf-parent"
          error={errs.parentId}
          hint={parents.length === 0 && !goals.isPending ? "No bigger goal to attach to yet - that's fine." : "Only bigger goals can be a parent."}
        >
          <Select id="gf-parent" value={f.parentId} onChange={(e) => set("parentId", e.target.value)} aria-invalid={!!errs.parentId}>
            <option value="">Stands on its own</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {LEVEL_LABELS[p.level]}: {p.title}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <Field label="Why it matters to you" htmlFor="gf-why" error={errs.why}>
        <Textarea id="gf-why" maxLength={1000} className="min-h-20" value={f.why} onChange={(e) => set("why", e.target.value)} />
      </Field>
      <div className="max-w-60">
        <Field label="By when? (optional)" htmlFor="gf-target" error={errs.targetDate}>
          <Input id="gf-target" type="date" value={f.targetDate} onChange={(e) => set("targetDate", e.target.value)} aria-invalid={!!errs.targetDate} />
        </Field>
      </div>

      <details className="rounded-2xl border border-border" open={!!(f.obstacle || f.ifThenPlan || f.successCriteria || f.motivationType || errs.obstacle || errs.ifThenPlan || errs.successCriteria) || undefined}>
        <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
          Plan for the hard moment <span className="font-normal text-muted">- recommended, 1 minute</span>
        </summary>
        <div className="space-y-4 border-t border-border p-4">
      <Field label="How you'll know it's done" htmlFor="gf-success" error={errs.successCriteria}>
        <Textarea id="gf-success" maxLength={1000} className="min-h-20" value={f.successCriteria} onChange={(e) => set("successCriteria", e.target.value)} />
      </Field>

      <div className="space-y-4">
        <div>
          <p className="text-[13px] text-muted">
            Picturing the goal is pleasant; naming what will get in the way - and deciding your response now - is what helps you follow through.
          </p>
        </div>
        <Field label="What could get in the way?" htmlFor="gf-obstacle" error={errs.obstacle} hint="Something inside you is often the real one (tiredness, doubt, a habit).">
          <Input id="gf-obstacle" maxLength={300} value={f.obstacle} onChange={(e) => set("obstacle", e.target.value)} placeholder="e.g. I'm too tired after work" aria-invalid={!!errs.obstacle} />
        </Field>
        <Field label="If that happens, I will..." htmlFor="gf-ifthen" error={errs.ifThenPlan} hint="One concrete action, so the decision is already made.">
          <Input
            id="gf-ifthen"
            maxLength={300}
            value={f.ifThenPlan}
            onChange={(e) => set("ifThenPlan", e.target.value)}
            placeholder="e.g. If I'm tired, I'll do just 10 minutes"
            aria-invalid={!!errs.ifThenPlan}
          />
        </Field>
        <div className="space-y-1.5">
          <p className="text-sm font-medium" id="gf-motivation-label">
            Would you still pursue this if nobody knew?
          </p>
          <div role="radiogroup" aria-labelledby="gf-motivation-label" className="flex flex-wrap gap-2">
            {(Object.keys(MOTIVATION_LABELS) as Motivation[]).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={f.motivationType === m}
                onClick={() => set("motivationType", f.motivationType === m ? "" : m)}
                className={cn(
                  "cursor-pointer rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                  f.motivationType === m ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-bg",
                )}
              >
                {MOTIVATION_LABELS[m]}
              </button>
            ))}
          </div>
          <p className="text-[13px] text-muted">Goals that feel like your own tend to last longer than ones done to please others. Tap again to clear.</p>
          {errs.motivationType && <p role="alert" className="text-[13px] text-danger">{errs.motivationType}</p>}
        </div>
      </div>
        </div>
      </details>

      <details className="rounded-2xl border border-border" open={!!(f.description || f.manualOn || errs.description || errs.category || errs.estimatedHours || errs.startDate || errs.priority || errs.manualProgress) || undefined}>
        <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium text-muted hover:text-fg [&::-webkit-details-marker]:hidden">
          More options <span className="font-normal">- category, dates, priority, difficulty, notes</span>
        </summary>
        <div className="space-y-4 border-t border-border p-4">
      <Field label="Description (optional)" htmlFor="gf-desc" error={errs.description}>
        <Textarea id="gf-desc" maxLength={2000} className="min-h-20" value={f.description} onChange={(e) => set("description", e.target.value)} />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Category" htmlFor="gf-cat" error={errs.category}>
          <Select id="gf-cat" value={f.category} onChange={(e) => set("category", e.target.value as GoalCategory)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {label(c)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Estimated hours (optional)" htmlFor="gf-hours" error={errs.estimatedHours}>
          <Input id="gf-hours" type="number" min={0} max={99999} step="0.5" value={f.estimatedHours} onChange={(e) => set("estimatedHours", e.target.value)} />
        </Field>
        <Field label="Start date" htmlFor="gf-start" error={errs.startDate} hint={goal ? undefined : "Defaults to today."}>
          <Input id="gf-start" type="date" value={f.startDate} onChange={(e) => set("startDate", e.target.value)} />
        </Field>
      </div>

      <div className="space-y-1.5">
        <span className="text-sm font-medium">Priority</span>
        <Segmented
          label="Priority"
          value={f.priority}
          onChange={(v) => set("priority", v)}
          options={[
            { value: "1", label: "High" },
            { value: "2", label: "Medium" },
            { value: "3", label: "Low" },
          ]}
        />
        {errs.priority && <p role="alert" className="text-[13px] text-danger">{errs.priority}</p>}
      </div>
      <div className="space-y-1.5">
        <span className="text-sm font-medium">Difficulty</span>
        <Segmented
          label="Difficulty"
          value={f.difficulty}
          onChange={(v) => set("difficulty", v)}
          options={["1", "2", "3", "4", "5"].map((d) => ({ value: d, label: d }))}
        />
        <p className="text-[13px] text-muted">1 = easy, 5 = very hard</p>
      </div>

      <div className="space-y-2 rounded-2xl bg-surface-2 p-4">
        <label className="flex items-center justify-between gap-3 text-sm font-medium">
          Set progress manually
          <Switch checked={f.manualOn} onCheckedChange={(v) => set("manualOn", v)} aria-label="Set progress manually" />
        </label>
        <p className="text-[13px] text-muted">Normally progress is the average of milestones, tasks and sub-goals. A manual value overrides it.</p>
        {f.manualOn && (
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={f.manualProgress}
              onChange={(e) => set("manualProgress", e.target.value)}
              aria-label="Manual progress"
              className="flex-1 accent-[var(--accent)]"
            />
            <span className="w-12 text-right text-sm font-semibold tabular">{f.manualProgress}%</span>
          </div>
        )}
        {errs.manualProgress && <p role="alert" className="text-[13px] text-danger">{errs.manualProgress}</p>}
      </div>
        </div>
      </details>

      {save.isError && Object.keys(errs).length === 0 && (
        <p role="alert" className="text-sm text-danger">
          {errorMessage(save.error)}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="accent" loading={save.isPending}>
          {goal ? "Save goal" : "Create goal"}
        </Button>
      </div>
    </form>
  );
}

/** GoalForm in a bottom-sheet dialog. */
export function GoalFormDialog({
  open,
  onOpenChange,
  goal,
  defaultParentId,
  defaultLevel,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  goal?: Goal | null;
  defaultParentId?: string;
  defaultLevel?: GoalLevel;
  onSaved?: (g: GoalDetail) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>{goal ? "Edit goal" : "New goal"}</DialogTitle>
          <DialogDescription>Small and specific beats big and vague. You can always adjust later.</DialogDescription>
        </DialogHeader>
        <div className="overflow-y-auto px-5 pb-5 pt-2">
          {open && (
            <GoalForm
              goal={goal}
              defaultParentId={defaultParentId}
              defaultLevel={defaultLevel}
              onCancel={() => onOpenChange(false)}
              onSaved={(g) => {
                onOpenChange(false);
                onSaved?.(g);
              }}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
