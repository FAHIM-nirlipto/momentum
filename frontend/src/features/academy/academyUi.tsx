import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Dumbbell, FileText, Hammer, Repeat, type LucideIcon } from "lucide-react";
import { ApiError, errorMessage, http } from "@/lib/api";
import type { GoalList, ItemKind, LearningPath, LearningReviews } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/misc";

export const LEVELS = ["None", "Beginner", "Elementary", "Intermediate", "Advanced"];

export const LEVEL_HELP = [
  "I haven't really started.",
  "I know the basics and can follow a tutorial.",
  "I can build small things on my own, with lookups.",
  "I can build real things independently and explain my choices.",
  "I can design, debug and teach it to others.",
];

export const ITEM_KINDS: { value: ItemKind; label: string; icon: LucideIcon }[] = [
  { value: "LESSON", label: "Lesson", icon: BookOpen },
  { value: "EXERCISE", label: "Exercise", icon: Dumbbell },
  { value: "PRACTICE", label: "Practice", icon: Repeat },
  { value: "PROJECT", label: "Project", icon: Hammer },
  { value: "READING", label: "Reading", icon: FileText },
];

export function KindIcon({ kind, className }: { kind: string; className?: string }) {
  const Icon = ITEM_KINDS.find((k) => k.value === kind)?.icon ?? BookOpen;
  return <Icon className={className ?? "size-4"} aria-hidden />;
}

export const kindLabel = (k: string) => ITEM_KINDS.find((x) => x.value === k)?.label ?? k;

export type Activity = "ACTIVE_RECALL" | "PRACTICE" | "PROJECT" | "READING" | "VIDEO" | "REVIEW" | "TEACHING";

export const ACTIVITIES: { value: Activity; label: string; active: boolean; hint: string }[] = [
  { value: "ACTIVE_RECALL", label: "Active recall", active: true, hint: "Explaining or answering from memory before checking." },
  { value: "PRACTICE", label: "Practice", active: true, hint: "Exercises, drills, solving problems yourself." },
  { value: "PROJECT", label: "Project", active: true, hint: "Building something real with what you learned." },
  { value: "TEACHING", label: "Teaching", active: true, hint: "Explaining it to someone else, or writing it up." },
  { value: "REVIEW", label: "Review", active: true, hint: "Going back over earlier material and mistakes." },
  { value: "READING", label: "Reading", active: false, hint: "Books, docs, articles." },
  { value: "VIDEO", label: "Video", active: false, hint: "Courses and tutorials you watch." },
];

export const activityLabel = (a: string) => ACTIVITIES.find((x) => x.value === a)?.label ?? a;

/** Spaced reviews of finished modules (due + next 14 days). Shared by the Academy page and path pages. */
export function useLearningReviews() {
  return useQuery({ queryKey: ["academy", "reviews"], queryFn: () => http.get<LearningReviews>("/academy/reviews") });
}

export function useGoals() {
  return useQuery({ queryKey: ["goals"], queryFn: () => http.get<GoalList>("/goals") });
}

/** Create-a-path form used for both template tracks and custom paths. The server enforces the plan limit (403). */
export function NewPathForm({
  trackCode,
  defaultTitle = "",
  submitLabel = "Start this path",
  onCreated,
}: {
  trackCode?: string;
  defaultTitle?: string;
  submitLabel?: string;
  onCreated: (p: LearningPath) => void;
}) {
  const qc = useQueryClient();
  const goals = useGoals();
  const [title, setTitle] = useState(defaultTitle);
  const [why, setWhy] = useState("");
  const [current, setCurrent] = useState(0);
  const [target, setTarget] = useState(2);
  const [weekly, setWeekly] = useState("180");
  const [goalId, setGoalId] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!title.trim()) errs.title = "Give the path a name.";
    const w = Math.round(Number(weekly));
    if (!w || w < 15 || w > 3000) errs.weeklyMinutes = "Use 15 to 3000 minutes a week.";
    if (target <= current) errs.targetLevel = "Pick a level above where you are now.";
    setErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const p = await http.post<LearningPath>("/academy/paths", {
        trackCode: trackCode ?? null,
        title: title.trim(),
        why: why.trim() || null,
        currentLevel: current,
        targetLevel: target,
        weeklyMinutes: w,
        goalId: goalId || null,
      });
      qc.setQueryData(["path", p.id], p);
      void qc.invalidateQueries({ queryKey: ["academy"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      onCreated(p);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setErrors(err.fields);
      setFormError(err instanceof ApiError && err.status === 403 ? err.message : errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Name" htmlFor="np-title" error={errors.title}>
        <Input id="np-title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!errors.title} />
      </Field>
      <Field label="Where are you now? (be honest)" htmlFor="np-cur" error={errors.currentLevel} hint={LEVEL_HELP[current]}>
        <Select
          id="np-cur"
          value={current}
          onChange={(e) => {
            const v = Number(e.target.value);
            setCurrent(v);
            if (target <= v) setTarget(Math.min(4, v + 1));
          }}
        >
          {LEVELS.slice(0, 4).map((l, i) => (
            <option key={l} value={i}>
              {l}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Where do you want to get to?" htmlFor="np-target" error={errors.targetLevel} hint={LEVEL_HELP[target]}>
        <Select id="np-target" value={target} onChange={(e) => setTarget(Number(e.target.value))}>
          {LEVELS.map((l, i) =>
            i > current ? (
              <option key={l} value={i}>
                {l}
              </option>
            ) : null,
          )}
        </Select>
      </Field>
      <Field label="Minutes per week" htmlFor="np-week" error={errors.weeklyMinutes} hint="A steady amount you can keep beats an ambitious one. 3 hours a week is a solid start.">
        <Input id="np-week" type="number" inputMode="numeric" min={15} max={3000} step={15} value={weekly} onChange={(e) => setWeekly(e.target.value)} />
      </Field>
      <Field label="Supports a goal (optional)" htmlFor="np-goal" error={errors.goalId}>
        <Select id="np-goal" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
          <option value="">No goal</option>
          {(goals.data?.goals ?? [])
            .filter((g) => g.status === "ACTIVE")
            .map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
        </Select>
      </Field>
      <Field label="Why do you want this skill? (optional)" htmlFor="np-why" error={errors.why}>
        <Textarea id="np-why" maxLength={500} className="min-h-20" value={why} onChange={(e) => setWhy(e.target.value)} />
      </Field>
      {formError && (
        <p role="alert" className="rounded-2xl bg-warning-soft px-3 py-2 text-sm text-warning">
          {formError}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="submit" variant="accent" loading={saving}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
