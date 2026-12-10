import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  HelpCircle,
  NotebookPen,
  Pencil,
  Plus,
  Target,
  Timer,
  Trash2,
} from "lucide-react";
import { ApiError, errorMessage, http } from "@/lib/api";
import type { ItemKind, LearningItem, LearningModule, LearningPath } from "@/lib/types";
import { minutes, shortDate, timeAgo } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, Pill, Segmented, Select, Skeleton } from "@/components/ui/misc";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note, StatTile, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";
import { ITEM_KINDS, KindIcon, LEVELS, activityLabel, kindLabel, useGoals, useLearningReviews } from "./academyUi";

type ItemStatus = LearningItem["status"];
interface Quiz {
  source: "AI" | "RUBRIC";
  questions: { question: string; answer: string }[];
  note: string;
}

const MODULE_STATUS: Record<LearningModule["status"], { text: string; tone: string }> = {
  TODO: { text: "Not started", tone: "bg-surface-2 text-muted" },
  DOING: { text: "In progress", tone: "bg-info-soft text-info" },
  DONE: { text: "Items done - not checked yet", tone: "bg-warning-soft text-warning" },
  MASTERED: { text: "Mastered", tone: "bg-success-soft text-success" },
};

const RUBRIC_OPTIONS = [
  { value: "0", label: "Can't yet" },
  { value: "1", label: "With help" },
  { value: "2", label: "Confidently" },
];

function projectsReady(m: LearningModule) {
  const projects = m.items.filter((i) => i.kind === "PROJECT" && i.status !== "SKIPPED");
  return projects.length > 0 && projects.every((i) => i.status === "DONE" && !!i.evidence);
}

// ------------------------------------------------------------------ dialogs

function useApply(id: string) {
  const qc = useQueryClient();
  return (d: LearningPath) => {
    qc.setQueryData(["path", id], d);
    void qc.invalidateQueries({ queryKey: ["academy"] });
    void qc.invalidateQueries({ queryKey: ["dashboard"] });
  };
}

function ItemDialog({
  pathId,
  state,
  onClose,
}: {
  pathId: string;
  state: { moduleId: string; item?: LearningItem } | null;
  onClose: () => void;
}) {
  const apply = useApply(pathId);
  const [kind, setKind] = useState<ItemKind>("LESSON");
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [url, setUrl] = useState("");
  const [resName, setResName] = useState("");
  const [est, setEst] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!state) return;
    const it = state.item;
    setKind(it?.kind ?? "LESSON");
    setTitle(it?.title ?? "");
    setDetail(it?.detail ?? "");
    setUrl(it?.resourceUrl ?? "");
    setResName(it?.resourceName ?? "");
    setEst(it?.estMinutes ? String(it.estMinutes) : "");
    setErrors({});
  }, [state]);

  async function save() {
    if (!state) return;
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = "Add a title.";
    if (url.trim() && !/^https?:\/\/.+/.test(url.trim())) e.resourceUrl = "Use a full link starting with http:// or https://";
    setErrors(e);
    if (Object.keys(e).length) return;
    const body = {
      kind,
      title: title.trim(),
      detail: detail.trim() || null,
      resourceUrl: url.trim() || null,
      resourceName: resName.trim() || null,
      estMinutes: est ? Math.max(1, Math.min(6000, Math.round(Number(est)))) : null,
    };
    setSaving(true);
    try {
      const d = state.item ? await http.put<LearningPath>(`/academy/items/${state.item.id}`, body) : await http.post<LearningPath>(`/academy/modules/${state.moduleId}/items`, body);
      apply(d);
      toast.success(state.item ? "Item updated" : "Item added");
      onClose();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fields);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>{state?.item ? "Edit item" : "Add item"}</DialogTitle>
          <DialogDescription>Lessons and reading give input; exercises, practice and projects build the skill.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 overflow-y-auto px-5 pb-5">
          <Segmented label="Kind" size="sm" value={kind} onChange={setKind} options={ITEM_KINDS.map((k) => ({ value: k.value, label: k.label }))} />
          <Field label="Title" htmlFor="it-title" error={errors.title}>
            <Input id="it-title" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Details (optional)" htmlFor="it-detail" error={errors.detail}>
            <Textarea id="it-detail" maxLength={1000} className="min-h-20" value={detail} onChange={(e) => setDetail(e.target.value)} />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Resource link (optional)" htmlFor="it-url" error={errors.resourceUrl}>
              <Input id="it-url" type="url" maxLength={500} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
            </Field>
            <Field label="Resource name" htmlFor="it-rn" error={errors.resourceName}>
              <Input id="it-rn" maxLength={120} value={resName} onChange={(e) => setResName(e.target.value)} />
            </Field>
          </div>
          <Field label="Estimated minutes (optional)" htmlFor="it-est" error={errors.estMinutes}>
            <Input id="it-est" type="number" min={1} max={6000} inputMode="numeric" value={est} onChange={(e) => setEst(e.target.value)} />
          </Field>
          <div className="flex justify-end">
            <Button variant="accent" loading={saving} onClick={save}>
              Save
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ModuleDialog({ pathId, state, onClose }: { pathId: string; state: { module?: LearningModule } | null; onClose: () => void }) {
  const apply = useApply(pathId);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [level, setLevel] = useState("1");
  const [checks, setChecks] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!state) return;
    setTitle(state.module?.title ?? "");
    setSummary(state.module?.summary ?? "");
    setLevel(String(state.module?.level ?? 1));
    setChecks((state.module?.checks ?? []).join("\n"));
    setErrors({});
  }, [state]);

  async function save() {
    if (!state) return;
    const list = checks
      .split("\n")
      .map((c) => c.trim())
      .filter(Boolean);
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = "Add a title.";
    if (list.length > 6) e.checks = "Keep it to 6 checks or fewer.";
    if (list.some((c) => c.length > 200)) e.checks = "Each check can be up to 200 characters.";
    setErrors(e);
    if (Object.keys(e).length) return;
    const body = { title: title.trim(), summary: summary.trim() || null, level: Number(level), checks: list };
    setSaving(true);
    try {
      const d = state.module ? await http.put<LearningPath>(`/academy/modules/${state.module.id}`, body) : await http.post<LearningPath>(`/academy/paths/${pathId}/modules`, body);
      apply(d);
      toast.success(state.module ? "Module updated" : "Module added");
      onClose();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fields);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>{state?.module ? "Edit module" : "Add module"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 overflow-y-auto px-5 pb-5">
          <Field label="Title" htmlFor="m-title" error={errors.title}>
            <Input id="m-title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Summary (optional)" htmlFor="m-sum" error={errors.summary}>
            <Textarea id="m-sum" maxLength={500} className="min-h-20" value={summary} onChange={(e) => setSummary(e.target.value)} />
          </Field>
          <Field label="Level" htmlFor="m-level" error={errors.level}>
            <Select id="m-level" value={level} onChange={(e) => setLevel(e.target.value)}>
              {LEVELS.slice(1).map((l, i) => (
                <option key={l} value={i + 1}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Checks - one per line (up to 6)"
            htmlFor="m-checks"
            error={errors.checks}
            hint={'Concrete things you should be able to do, e.g. "Write a REST endpoint with validation". Used for "Check yourself".'}
          >
            <Textarea id="m-checks" className="min-h-28" value={checks} onChange={(e) => setChecks(e.target.value)} />
          </Field>
          <div className="flex justify-end">
            <Button variant="accent" loading={saving} onClick={save}>
              Save
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ResultBox({ result }: { result: NonNullable<LearningPath["result"]> }) {
  return (
    <div role="status" className={cn("rounded-2xl px-4 py-3 text-sm", result.mastered ? "bg-success-soft text-success" : "bg-accent-soft text-accent-strong")}>
      <p className="font-display text-2xl font-semibold tabular">{result.score}%</p>
      <p>{result.message}</p>
    </div>
  );
}

function RubricDialog({ pathId, module, onClose }: { pathId: string; module: LearningModule | null; onClose: () => void }) {
  const apply = useApply(pathId);
  const [answers, setAnswers] = useState<(string | null)[]>([]);
  const [notes, setNotes] = useState("");
  const [result, setResult] = useState<LearningPath["result"] | null>(null);

  useEffect(() => {
    if (module) {
      setAnswers(module.checks.map(() => null));
      setNotes("");
      setResult(null);
    }
  }, [module]);

  const submit = useAction(
    () =>
      http.post<LearningPath>(`/academy/modules/${module!.id}/assessments`, {
        kind: "SELF_RUBRIC",
        rubric: answers.map((a) => Number(a)),
        notes: notes.trim() || null,
      }),
    {
      onSuccess: (d) => {
        apply(d);
        setResult(d.result ?? null);
      },
    },
  );

  const complete = answers.length > 0 && answers.every((a) => a !== null);
  return (
    <Dialog open={!!module} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>Check yourself</DialogTitle>
          <DialogDescription>
            {module?.title}. Answer honestly - try each one for real first if you can. 80% or more, plus any project finished with evidence, marks the module mastered.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 overflow-y-auto px-5 pb-5">
          {result ? (
            <>
              <ResultBox result={result} />
              <div className="flex justify-end">
                <Button variant="accent" onClick={onClose}>
                  Done
                </Button>
              </div>
            </>
          ) : (
            <>
              <ol className="space-y-4">
                {module?.checks.map((c, i) => (
                  <li key={i} className="space-y-2">
                    <p className="text-sm font-medium">
                      {i + 1}. {c}
                    </p>
                    <Segmented
                      label={c}
                      size="sm"
                      value={answers[i] ?? ""}
                      onChange={(v) => setAnswers((a) => a.map((x, j) => (j === i ? v : x)))}
                      options={RUBRIC_OPTIONS}
                    />
                  </li>
                ))}
              </ol>
              <Field label="Notes (optional)" htmlFor="rb-notes">
                <Textarea id="rb-notes" maxLength={1000} className="min-h-16" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted">{complete ? "Ready" : "Answer every check"}</span>
                <Button variant="accent" disabled={!complete} loading={submit.isPending} onClick={() => submit.mutate()}>
                  Submit
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ProjectReviewDialog({ pathId, module, onClose }: { pathId: string; module: LearningModule | null; onClose: () => void }) {
  const apply = useApply(pathId);
  const [score, setScore] = useState(70);
  const [notes, setNotes] = useState("");
  const [result, setResult] = useState<LearningPath["result"] | null>(null);
  useEffect(() => {
    if (module) {
      setScore(70);
      setNotes("");
      setResult(null);
    }
  }, [module]);
  const submit = useAction(
    () => http.post<LearningPath>(`/academy/modules/${module!.id}/assessments`, { kind: "PROJECT_REVIEW", score, notes: notes.trim() || null }),
    {
      onSuccess: (d) => {
        apply(d);
        setResult(d.result ?? null);
      },
    },
  );
  const projects = module?.items.filter((i) => i.kind === "PROJECT") ?? [];
  return (
    <Dialog open={!!module} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>Review your project</DialogTitle>
          <DialogDescription>Look at what you built against the module's checks and rate it honestly. Ideally ask someone to look at it too.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 overflow-y-auto px-5 pb-5">
          {result ? (
            <>
              <ResultBox result={result} />
              <div className="flex justify-end">
                <Button variant="accent" onClick={onClose}>
                  Done
                </Button>
              </div>
            </>
          ) : (
            <>
              <ul className="space-y-1 text-sm">
                {projects.map((p) => (
                  <li key={p.id}>
                    <span className="font-medium">{p.title}</span>
                    {p.evidence && <span className="block break-words text-xs text-muted">Evidence: {p.evidence}</span>}
                  </li>
                ))}
              </ul>
              <div className="space-y-2">
                <label htmlFor="pr-score" className="flex justify-between text-sm font-medium">
                  <span>How well does it meet the checks?</span>
                  <span className="tabular">{score}%</span>
                </label>
                <input id="pr-score" type="range" min={0} max={100} step={5} value={score} onChange={(e) => setScore(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
              </div>
              <Field label="What works, what's missing (optional)" htmlFor="pr-notes">
                <Textarea id="pr-notes" maxLength={1000} className="min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
              <div className="flex justify-end">
                <Button variant="accent" loading={submit.isPending} onClick={() => submit.mutate()}>
                  Submit review
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function QuizDialog({
  pathId,
  module,
  onClose,
  onRubric,
}: {
  pathId: string;
  module: LearningModule | null;
  onClose: () => void;
  onRubric: (m: LearningModule) => void;
}) {
  const apply = useApply(pathId);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<boolean[]>([]);
  const [correct, setCorrect] = useState<boolean[]>([]);
  const [result, setResult] = useState<LearningPath["result"] | null>(null);

  async function load(m: LearningModule) {
    setLoading(true);
    setLoadError(null);
    setQuiz(null);
    setResult(null);
    try {
      const qz = await http.post<Quiz>(`/academy/modules/${m.id}/quiz`);
      setQuiz(qz);
      setRevealed(qz.questions.map(() => false));
      setCorrect(qz.questions.map(() => false));
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (module) void load(module);
  }, [module]);

  const total = Math.min(20, quiz?.questions.length ?? 0);
  const submit = useAction(
    () =>
      http.post<LearningPath>(`/academy/modules/${module!.id}/assessments`, {
        kind: "AI_QUIZ",
        correct: Math.min(total, correct.filter(Boolean).length),
        total,
      }),
    {
      onSuccess: (d) => {
        apply(d);
        setResult(d.result ?? null);
      },
    },
  );
  const allRevealed = revealed.length > 0 && revealed.every(Boolean);

  return (
    <Dialog open={!!module} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>Practice questions</DialogTitle>
          <DialogDescription>{module?.title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 overflow-y-auto px-5 pb-5">
          {loading ? (
            <Skeleton className="h-40" />
          ) : loadError ? (
            <ErrorState message={loadError} onRetry={() => module && load(module)} />
          ) : result ? (
            <>
              <ResultBox result={result} />
              <div className="flex justify-end">
                <Button variant="accent" onClick={onClose}>
                  Done
                </Button>
              </div>
            </>
          ) : quiz ? (
            <>
              <Note>{quiz.note}</Note>
              {quiz.questions.length === 0 ? (
                <p className="text-sm text-muted">This module has no checks yet. Edit the module to add a few, then come back.</p>
              ) : (
                <ol className="space-y-3">
                  {quiz.questions.map((q, i) => (
                    <li key={i} className="rounded-2xl bg-surface-2 p-3 text-sm">
                      <p className="font-medium">
                        {i + 1}. {q.question}
                      </p>
                      {quiz.source === "AI" &&
                        (revealed[i] ? (
                          <div className="mt-2 space-y-2">
                            <p className="whitespace-pre-wrap text-muted">{q.answer}</p>
                            <label className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={correct[i] ?? false}
                                onChange={(e) => setCorrect((c) => c.map((x, j) => (j === i ? e.target.checked : x)))}
                                className="size-4 accent-[var(--accent)]"
                              />
                              I got this right
                            </label>
                          </div>
                        ) : (
                          <Button size="sm" variant="ghost" className="mt-1" onClick={() => setRevealed((r) => r.map((x, j) => (j === i ? true : x)))}>
                            Reveal answer
                          </Button>
                        ))}
                    </li>
                  ))}
                </ol>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="ghost" onClick={() => module && load(module)}>
                  New set
                </Button>
                {quiz.source === "AI" ? (
                  <Button variant="accent" disabled={!allRevealed || total === 0} loading={submit.isPending} onClick={() => submit.mutate()}>
                    {allRevealed ? `Submit ${correct.filter(Boolean).length} / ${total}` : "Reveal all to submit"}
                  </Button>
                ) : (
                  module &&
                  module.checks.length > 0 && (
                    <Button
                      variant="accent"
                      onClick={() => {
                        const m = module;
                        onClose();
                        onRubric(m);
                      }}
                    >
                      Rate myself on these
                    </Button>
                  )
                )}
              </div>
            </>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EditPathDialog({ path, open, onOpenChange }: { path: LearningPath; open: boolean; onOpenChange: (o: boolean) => void }) {
  const apply = useApply(path.id);
  const goals = useGoals();
  const [title, setTitle] = useState(path.title);
  const [why, setWhy] = useState(path.why ?? "");
  const [target, setTarget] = useState(path.targetLevel);
  const [weekly, setWeekly] = useState(String(path.weeklyMinutes));
  const [status, setStatus] = useState(path.status);
  const [goalId, setGoalId] = useState(path.goalId ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(path.title);
      setWhy(path.why ?? "");
      setTarget(path.targetLevel);
      setWeekly(String(path.weeklyMinutes));
      setStatus(path.status);
      setGoalId(path.goalId ?? "");
      setErrors({});
      setFormError(null);
    }
  }, [open, path]);

  async function save() {
    const w = Math.round(Number(weekly));
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = "Add a name.";
    if (!w || w < 15 || w > 3000) e.weeklyMinutes = "Use 15 to 3000 minutes a week.";
    setErrors(e);
    setFormError(null);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const d = await http.put<LearningPath>(`/academy/paths/${path.id}`, { goalId: goalId || null, title: title.trim(), why: why.trim() || null, targetLevel: target, weeklyMinutes: w, status });
      apply(d);
      toast.success("Path updated");
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fields);
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>Edit path</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 overflow-y-auto px-5 pb-5">
          <Field label="Name" htmlFor="ep-title" error={errors.title}>
            <Input id="ep-title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Target level" htmlFor="ep-target" error={errors.targetLevel} hint="Your current level only changes through checks.">
            <Select id="ep-target" value={target} onChange={(e) => setTarget(Number(e.target.value))}>
              {LEVELS.map((l, i) =>
                i >= 1 ? (
                  <option key={l} value={i}>
                    {l}
                  </option>
                ) : null,
              )}
            </Select>
          </Field>
          <Field label="Minutes per week" htmlFor="ep-week" error={errors.weeklyMinutes}>
            <Input id="ep-week" type="number" min={15} max={3000} step={15} inputMode="numeric" value={weekly} onChange={(e) => setWeekly(e.target.value)} />
          </Field>
          <Field label="Status" htmlFor="ep-status" error={errors.status}>
            <Select id="ep-status" value={status} onChange={(e) => setStatus(e.target.value as LearningPath["status"])}>
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
              <option value="COMPLETED">Completed</option>
              <option value="ARCHIVED">Archived</option>
            </Select>
          </Field>
          <Field label="Supports a goal" htmlFor="ep-goal" error={errors.goalId}>
            <Select id="ep-goal" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
              <option value="">No goal</option>
              {(goals.data?.goals ?? [])
                .filter((g) => g.status === "ACTIVE" || g.id === goalId)
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Why" htmlFor="ep-why" error={errors.why}>
            <Textarea id="ep-why" maxLength={500} className="min-h-20" value={why} onChange={(e) => setWhy(e.target.value)} />
          </Field>
          {formError && (
            <p role="alert" className="rounded-2xl bg-warning-soft px-3 py-2 text-sm text-warning">
              {formError}
            </p>
          )}
          <div className="flex justify-end">
            <Button variant="accent" loading={saving} onClick={save}>
              Save
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ page

export default function PathPage() {
  const { id = "" } = useParams();
  const apply = useApply(id);
  const q = useQuery({ queryKey: ["path", id], queryFn: () => http.get<LearningPath>(`/academy/paths/${id}`) });
  const reviews = useLearningReviews();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [initOpen, setInitOpen] = useState(false);
  const [itemDlg, setItemDlg] = useState<{ moduleId: string; item?: LearningItem } | null>(null);
  const [moduleDlg, setModuleDlg] = useState<{ module?: LearningModule } | null>(null);
  const [rubric, setRubric] = useState<LearningModule | null>(null);
  const [review, setReview] = useState<LearningModule | null>(null);
  const [quiz, setQuiz] = useState<LearningModule | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [evidenceFor, setEvidenceFor] = useState<LearningItem | null>(null);
  const [evidence, setEvidence] = useState("");
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [del, setDel] = useState<{ kind: "item" | "module"; id: string; title: string } | null>(null);

  const itemStatus = useAction(
    (v: { itemId: string; status: ItemStatus; evidence?: string | null }) => http.post<LearningPath>(`/academy/items/${v.itemId}/status`, { status: v.status, evidence: v.evidence ?? null }),
    {
      onSuccess: (d, v) => {
        apply(d);
        if (v.status === "DONE") toast.success("Nice work - marked done.");
        setEvidenceFor(null);
      },
    },
  );
  const remove = useAction(
    (v: { kind: "item" | "module"; id: string }) => http.del<LearningPath>(v.kind === "item" ? `/academy/items/${v.id}` : `/academy/modules/${v.id}`),
    {
      success: "Removed",
      onSuccess: (d) => {
        apply(d);
        setDel(null);
      },
    },
  );

  useEffect(() => {
    if (!q.data || initOpen) return;
    const next = q.data.next;
    const m = q.data.modules.find((x) => (next?.moduleId ? x.id === next.moduleId : next?.id ? x.items.some((i) => i.id === next.id) : false)) ?? q.data.modules.find((x) => x.status !== "MASTERED");
    if (m) setOpen(new Set([m.id]));
    setInitOpen(true);
  }, [q.data, initOpen]);

  if (q.isLoading)
    return (
      <div className="space-y-4">
        <Skeleton className="h-20" />
        <Skeleton className="h-32" />
        <Skeleton className="h-80" />
      </div>
    );
  if (q.isError || !q.data) return <ErrorState message="We couldn't load this path." onRetry={() => q.refetch()} />;
  const p = q.data;
  const names = p.levelNames?.length ? p.levelNames : LEVELS;
  const toggle = (mid: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(mid)) n.delete(mid);
      else n.add(mid);
      return n;
    });
  const moduleOf = (mid?: string) => p.modules.find((m) => m.id === mid) ?? null;
  // earliest open review per module (the API lists what is due plus the next 14 days, sorted by date)
  const nextReview = new Map<string, { dueDate: string; due: boolean }>();
  (reviews.data?.due ?? []).forEach((r) => !nextReview.has(r.moduleId) && nextReview.set(r.moduleId, { dueDate: r.dueDate, due: true }));
  (reviews.data?.upcoming ?? []).forEach((r) => !nextReview.has(r.moduleId) && nextReview.set(r.moduleId, { dueDate: r.dueDate, due: false }));

  function changeStatus(item: LearningItem, s: ItemStatus) {
    if (s === item.status) return;
    if (s === "DONE" && item.kind === "PROJECT") {
      setEvidence(item.evidence ?? "");
      setEvidenceError(null);
      setEvidenceFor(item);
      return;
    }
    itemStatus.mutate({ itemId: item.id, status: s });
  }

  const sessionLink = (itemId?: string) => `/academy/paths/${p.id}/session${itemId ? `?item=${itemId}` : ""}`;
  const weekPct = p.weeklyMinutes ? Math.round((Number(p.stats.last7Minutes) / p.weeklyMinutes) * 100) : 0;

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link to="/academy">
          <ArrowLeft aria-hidden /> Academy
        </Link>
      </Button>
      <PageHeader
        eyebrow={p.trackTitle ?? "Custom path"}
        title={p.title}
        description={p.why ?? undefined}
        actions={
          <>
            <Button asChild variant="accent">
              <Link to={sessionLink()}>
                <NotebookPen aria-hidden /> Log a learning session
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/focus">
                <Timer aria-hidden /> Study in focus mode
              </Link>
            </Button>
            <Button variant="ghost" size="icon" aria-label="Edit path" onClick={() => setEditOpen(true)}>
              <Pencil aria-hidden />
            </Button>
          </>
        }
      />

      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="text-xs font-medium text-muted">Level</p>
          <p className="font-display text-2xl font-semibold">
            {names[p.currentLevel]} <ArrowRight className="inline size-5 text-muted" aria-label="to" /> {names[p.targetLevel]}
          </p>
          <p className="mt-1 text-sm text-muted">Your level only rises when you pass a module check - time spent alone doesn't count as mastery.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {p.status !== "ACTIVE" && <Pill className="bg-surface-2 text-muted">{p.status.toLowerCase()}</Pill>}
          {p.goalTitle && p.goalId && (
            <Link to={`/goals/${p.goalId}`}>
              <Pill className="bg-accent-soft text-accent-strong">
                <Target className="size-3" aria-hidden /> {p.goalTitle}
              </Pill>
            </Link>
          )}
        </div>
      </Card>

      {p.next && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-accent/30 bg-accent-soft p-5">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-accent-strong">Next step</p>
            <p className="font-semibold">{p.next.title}</p>
            <p className="text-sm text-muted">{p.next.moduleTitle}</p>
          </div>
          {p.next.action === "ASSESS" ? (
            <Button variant="accent" onClick={() => setRubric(moduleOf(p.next?.moduleId))} disabled={!moduleOf(p.next.moduleId)?.checks.length}>
              <Award aria-hidden /> Check yourself
            </Button>
          ) : (
            <div className="flex flex-wrap gap-2">
              {p.next.action === "START" && p.next.id && (
                <Button variant="outline" loading={itemStatus.isPending} onClick={() => itemStatus.mutate({ itemId: p.next!.id!, status: "DOING" })}>
                  Start it
                </Button>
              )}
              <Button asChild variant="accent">
                <Link to={sessionLink(p.next.id)}>Log a session on it</Link>
              </Button>
            </div>
          )}
        </Card>
      )}

      <section className="space-y-3">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Total time" value={minutes(Number(p.stats.totalMinutes))} hint={`${p.stats.sessions} sessions`} />
          <StatTile label="Last 7 days" value={minutes(Number(p.stats.last7Minutes))} hint={`${weekPct}% of ${minutes(p.weeklyMinutes)} plan`} />
          <StatTile label="Active practice" value={p.stats.activeShare === null ? "-" : `${p.stats.activeShare}%`} hint="vs reading / video" />
          <StatTile
            label="Modules mastered"
            value={`${p.modules.filter((m) => m.status === "MASTERED").length} / ${p.modules.length}`}
            hint="by assessment"
          />
        </div>
        {p.stats.hint && <p className="rounded-2xl bg-info-soft px-4 py-3 text-sm text-info">{p.stats.hint}</p>}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold">Modules</h2>
          <Button size="sm" variant="outline" onClick={() => setModuleDlg({})}>
            <Plus aria-hidden /> Add module
          </Button>
        </div>
        {p.modules.length === 0 ? (
          <Card>
            <EmptyState
              title="No modules yet"
              description="Break the skill into a few modules, each with things you should be able to do at the end."
              action={
                <Button variant="accent" onClick={() => setModuleDlg({})}>
                  Add the first module
                </Button>
              }
            />
          </Card>
        ) : (
          <ul className="space-y-3">
            {p.modules.map((m) => {
              const isOpen = open.has(m.id);
              const done = m.items.filter((i) => i.status === "DONE").length;
              const st = MODULE_STATUS[m.status];
              return (
                <li key={m.id}>
                  <Card>
                    <button
                      type="button"
                      onClick={() => toggle(m.id)}
                      aria-expanded={isOpen}
                      className="flex w-full cursor-pointer items-start gap-3 p-5 text-left"
                    >
                      {isOpen ? <ChevronDown className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden /> : <ChevronRight className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />}
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{m.title}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                          <Pill className={st.tone}>{st.text}</Pill>
                          <span>{names[m.level]}</span>
                          <span>
                            {done}/{m.items.length} items
                          </span>
                          {m.bestScore !== null && <span>best check {m.bestScore}%</span>}
                          {(m.status === "DONE" || m.status === "MASTERED") && nextReview.has(m.id) && (
                            <span className="inline-flex items-center gap-1 text-accent-strong">
                              <Brain className="size-3.5" aria-hidden />
                              {nextReview.get(m.id)!.due ? "review ready" : `next review ${shortDate(nextReview.get(m.id)!.dueDate)}`}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                    {isOpen && (
                      <div className="space-y-4 border-t border-border p-5">
                        {m.summary && <p className="text-sm text-muted">{m.summary}</p>}
                        {nextReview.get(m.id)?.due && (
                          <p className="rounded-2xl bg-accent-soft px-3 py-2 text-sm text-accent-strong">
                            A spaced review of this module is ready.{" "}
                            <Link to="/academy" className="font-semibold underline">
                              Review it on the Academy page
                            </Link>
                          </p>
                        )}
                        {m.items.length === 0 ? (
                          <p className="text-sm text-muted">No items in this module yet.</p>
                        ) : (
                          <ul className="space-y-2">
                            {m.items.map((it) => (
                              <li key={it.id} className="rounded-2xl bg-surface-2 p-3">
                                <div className="flex items-start gap-3">
                                  <span className="mt-0.5 text-muted" title={kindLabel(it.kind)}>
                                    <KindIcon kind={it.kind} />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                      <p className={cn("text-sm font-medium", it.status === "DONE" && "text-muted line-through decoration-1", it.status === "SKIPPED" && "text-muted")}>
                                        {it.title}
                                      </p>
                                      <span className="flex shrink-0">
                                        <Button size="icon-sm" variant="ghost" aria-label={`Edit ${it.title}`} onClick={() => setItemDlg({ moduleId: m.id, item: it })}>
                                          <Pencil aria-hidden />
                                        </Button>
                                        <Button size="icon-sm" variant="ghost" aria-label={`Delete ${it.title}`} onClick={() => setDel({ kind: "item", id: it.id, title: it.title })}>
                                          <Trash2 aria-hidden />
                                        </Button>
                                      </span>
                                    </div>
                                    <p className="text-xs text-muted">
                                      {kindLabel(it.kind)}
                                      {it.estMinutes ? ` - ${minutes(it.estMinutes)}` : ""}
                                    </p>
                                    {it.detail && <p className="mt-1 text-sm text-muted">{it.detail}</p>}
                                    {it.resourceUrl && (
                                      <a
                                        href={it.resourceUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-accent-strong hover:underline"
                                      >
                                        {it.resourceName || "Resource"} <ExternalLink className="size-3" aria-hidden />
                                      </a>
                                    )}
                                    {it.evidence && <p className="mt-1 break-words text-xs text-muted">Evidence: {it.evidence}</p>}
                                    <div className="mt-2 flex flex-wrap items-center gap-2">
                                      <Segmented
                                        label={`Status of ${it.title}`}
                                        size="sm"
                                        value={it.status}
                                        onChange={(s) => changeStatus(it, s)}
                                        options={[
                                          { value: "TODO", label: "To do" },
                                          { value: "DOING", label: "Doing" },
                                          { value: "DONE", label: "Done" },
                                          { value: "SKIPPED", label: "Skip" },
                                        ]}
                                      />
                                      <Link to={sessionLink(it.id)} className="text-xs font-semibold text-accent-strong hover:underline">
                                        Log session
                                      </Link>
                                    </div>
                                  </div>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                        {m.checks.length > 0 ? (
                          <div>
                            <p className="text-xs font-semibold text-muted">By the end you should be able to</p>
                            <ul className="mt-1 space-y-1 text-sm">
                              {m.checks.map((c, i) => (
                                <li key={i} className="flex gap-2">
                                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden /> {c}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : (
                          <p className="text-xs text-muted">Add checks to this module (Edit module) to be able to check yourself.</p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {m.checks.length > 0 && (
                            <Button size="sm" variant="accent" onClick={() => setRubric(m)}>
                              <Award aria-hidden /> Check yourself
                            </Button>
                          )}
                          {projectsReady(m) && (
                            <Button size="sm" variant="outline" onClick={() => setReview(m)}>
                              Project review
                            </Button>
                          )}
                          <Button size="sm" variant="outline" onClick={() => setQuiz(m)}>
                            <HelpCircle aria-hidden /> Practice questions
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setItemDlg({ moduleId: m.id })}>
                            <Plus aria-hidden /> Add item
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setModuleDlg({ module: m })}>
                            <Pencil aria-hidden /> Edit module
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setDel({ kind: "module", id: m.id, title: m.title })}>
                            <Trash2 aria-hidden /> Delete
                          </Button>
                        </div>
                        {m.assessments > 0 && <Note>{m.assessments} check{m.assessments === 1 ? "" : "s"} taken. Mastery needs 80%+ and any project finished with evidence.</Note>}
                      </div>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Weekly learning time" description="Last 12 weeks" />
          <div className="h-52 p-3 pt-4">
            {p.stats.weekly.length === 0 ? (
              <p className="px-2 text-sm text-muted">Log a session to start the chart.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={p.stats.weekly.map((w) => ({ ...w, minutes: Number(w.minutes) }))} margin={{ left: -20, right: 8, top: 4 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="week" tickFormatter={(d: string) => shortDate(d)} {...chartAxis} />
                  <YAxis allowDecimals={false} {...chartAxis} />
                  <Tooltip {...chartTooltip} labelFormatter={(d) => `Week of ${shortDate(String(d))}`} formatter={(v) => minutes(Number(v))} />
                  <Bar dataKey="minutes" name="Minutes" fill={chart(0)} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="What you found hard" description="From your session notes - good material for the next review." />
          <div className="p-5 pt-3">
            {p.stats.struggles.length === 0 ? (
              <p className="text-sm text-muted">Nothing noted yet.</p>
            ) : (
              <ul className="space-y-2">
                {p.stats.struggles.map((s, i) => (
                  <li key={i} className="rounded-2xl bg-surface-2 px-3 py-2 text-sm">
                    <span className="text-xs text-muted">{shortDate(s.date)}</span>
                    <p>{s.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Recent sessions" />
          <div className="p-5 pt-3">
            {p.sessions.length === 0 ? (
              <p className="text-sm text-muted">
                No sessions yet.{" "}
                <Link to={sessionLink()} className="font-semibold text-accent-strong hover:underline">
                  Log one
                </Link>
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {p.sessions.map((s) => (
                  <li key={s.id} className="py-2.5 text-sm">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-medium">
                        {activityLabel(s.activity)} - {minutes(s.minutes)}
                      </span>
                      <span className="text-xs text-muted">{shortDate(s.localDate)}</span>
                    </div>
                    {s.itemTitle && <p className="text-xs text-muted">{s.itemTitle}</p>}
                    {s.target && (
                      <p className="mt-0.5 text-xs">
                        <span className="text-muted">Practised: </span>
                        {s.target}
                      </p>
                    )}
                    {s.whatLearned && <p className="mt-0.5">{s.whatLearned}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Checks taken" />
          <div className="p-5 pt-3">
            {p.assessmentHistory.length === 0 ? (
              <p className="text-sm text-muted">No checks yet. When a module's items are done, check yourself to see what you can really do.</p>
            ) : (
              <ul className="divide-y divide-border">
                {p.assessmentHistory.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="font-medium">{a.moduleTitle ?? "Module"}</span>
                      <span className="block text-xs text-muted">
                        {a.kind === "SELF_RUBRIC" ? "Self-check" : a.kind === "PROJECT_REVIEW" ? "Project review" : "Practice questions"} - {timeAgo(a.takenAt)}
                      </span>
                    </span>
                    <span className="font-display text-lg font-semibold tabular">{a.score}%</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <ItemDialog pathId={p.id} state={itemDlg} onClose={() => setItemDlg(null)} />
      <ModuleDialog pathId={p.id} state={moduleDlg} onClose={() => setModuleDlg(null)} />
      <RubricDialog pathId={p.id} module={rubric} onClose={() => setRubric(null)} />
      <ProjectReviewDialog pathId={p.id} module={review} onClose={() => setReview(null)} />
      <QuizDialog pathId={p.id} module={quiz} onClose={() => setQuiz(null)} onRubric={(m) => setRubric(m)} />
      <EditPathDialog path={p} open={editOpen} onOpenChange={setEditOpen} />

      <Dialog open={!!evidenceFor} onOpenChange={(o) => !o && setEvidenceFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Show what you built</DialogTitle>
            <DialogDescription>A finished project needs evidence: a repository or demo link, or a short description of what it does.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 px-5 pb-5">
            <Field label="Evidence" htmlFor="ev-text" error={evidenceError ?? undefined}>
              <Textarea id="ev-text" maxLength={1000} className="min-h-24" value={evidence} onChange={(e) => setEvidence(e.target.value)} />
            </Field>
            <div className="flex justify-end">
              <Button
                variant="accent"
                loading={itemStatus.isPending}
                onClick={() => {
                  if (!evidence.trim()) {
                    setEvidenceError("Add a link or a short description.");
                    return;
                  }
                  if (evidenceFor) itemStatus.mutate({ itemId: evidenceFor.id, status: "DONE", evidence: evidence.trim() });
                }}
              >
                Mark project done
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={del?.kind === "module" ? "Delete this module?" : "Delete this item?"}
        description={del ? `"${del.title}"${del.kind === "module" ? " and all its items" : ""} will be removed. This can't be undone.` : undefined}
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => del && remove.mutate({ kind: del.kind, id: del.id })}
      />
    </div>
  );
}
