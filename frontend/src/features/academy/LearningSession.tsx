import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Brain, Pause, Play, RotateCcw } from "lucide-react";
import { ApiError, errorMessage, http } from "@/lib/api";
import type { LearningPath } from "@/lib/types";
import { hms } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Card, ErrorState, PageHeader, Segmented, Select, Skeleton } from "@/components/ui/misc";
import { Note } from "@/components/layout/Shared";
import { ACTIVITIES, type Activity } from "./academyUi";

const DIFFICULTY = [
  { value: "1", label: "Easy" },
  { value: "2", label: "OK" },
  { value: "3", label: "Stretching" },
  { value: "4", label: "Hard" },
  { value: "5", label: "Too hard" },
];

/** A display-only stopwatch: the elapsed time just fills the minutes field. */
function Stopwatch({ onUse }: { onUse: (minutes: number) => void }) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [acc, setAcc] = useState(0);
  const now = useNow(startedAt ? 1000 : 60_000);
  const elapsed = acc + (startedAt ? now - startedAt : 0);
  const secs = Math.floor(elapsed / 1000);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface-2 p-3">
      <span className="font-display text-2xl font-semibold tabular" aria-live="off">
        {hms(secs)}
      </span>
      <div className="flex flex-wrap gap-1">
        {startedAt ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setAcc((a) => a + Date.now() - startedAt);
              setStartedAt(null);
            }}
          >
            <Pause aria-hidden /> Pause
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setStartedAt(Date.now())}>
            <Play aria-hidden /> {acc ? "Resume" : "Start stopwatch"}
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          aria-label="Reset stopwatch"
          disabled={!startedAt && !acc}
          onClick={() => {
            setStartedAt(null);
            setAcc(0);
          }}
        >
          <RotateCcw aria-hidden />
        </Button>
        <Button size="sm" variant="secondary" disabled={secs < 30} onClick={() => onUse(Math.max(1, Math.round(secs / 60)))}>
          Use this time
        </Button>
      </div>
    </div>
  );
}

export default function LearningSession() {
  const { id = "" } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["path", id], queryFn: () => http.get<LearningPath>(`/academy/paths/${id}`) });
  const [itemId, setItemId] = useState(sp.get("item") ?? "");
  const [activity, setActivity] = useState<Activity>("PRACTICE");
  const [mins, setMins] = useState("30");
  const [learned, setLearned] = useState("");
  const [struggled, setStruggled] = useState("");
  const [difficulty, setDifficulty] = useState("3");
  const [target, setTarget] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [quizText, setQuizText] = useState("");

  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const p = q.data;
  const act = ACTIVITIES.find((a) => a.value === activity)!;

  async function save() {
    const m = Math.round(Number(mins));
    if (!m || m < 1 || m > 720) {
      setErrors({ minutes: "Use 1 to 720 minutes." });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const d = await http.post<LearningPath>(`/academy/paths/${id}/sessions`, {
        itemId: itemId || null,
        activity,
        target: target.trim() || null,
        minutes: m,
        whatLearned: learned.trim() || null,
        struggledWith: struggled.trim() || null,
        difficulty: Number(difficulty),
      });
      qc.setQueryData(["path", id], d);
      void qc.invalidateQueries({ queryKey: ["academy"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Session saved");
      setSavedOk(true);
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  if (savedOk) {
    const back = () => nav(`/academy/paths/${id}`);
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <PageHeader eyebrow="Session saved" title="One-minute self-quiz" description="Optional, but it's the fastest way to make today's session stick." />
        <Card className="space-y-4 p-5">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-spark-soft text-spark">
              <Brain className="size-5" aria-hidden />
            </div>
            <p className="text-sm text-muted">
              Without looking at your notes, write down the 2-3 key points from this session. Pulling them out of memory now - while it's a little
              effortful - helps you keep them far better than re-reading.
            </p>
          </div>
          <Field label="Key points, from memory" htmlFor="ls-quiz" hint="Stays on this screen only - it isn't saved anywhere.">
            <Textarea
              id="ls-quiz"
              autoFocus
              maxLength={2000}
              className="min-h-32"
              placeholder={"1.\n2.\n3."}
              value={quizText}
              onChange={(e) => setQuizText(e.target.value)}
            />
          </Field>
          {quizText.trim() && (
            <p className="rounded-2xl bg-info-soft px-3 py-2 text-sm text-info">
              Now compare with your notes. Anything you missed or got wrong is a good target for your next session.
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            {!quizText.trim() && (
              <Button variant="ghost" onClick={back}>
                Skip
              </Button>
            )}
            <Button variant="accent" onClick={back}>
              {quizText.trim() ? "Done - back to the path" : "Back to the path"}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link to={`/academy/paths/${id}`}>
          <ArrowLeft aria-hidden /> {p.title}
        </Link>
      </Button>
      <PageHeader eyebrow="Learning session" title="What did you work on?" description="A quick record helps you see what's working - and what to revisit." />

      <Card className="space-y-5 p-5">
        <Field label="Item (optional)" htmlFor="ls-item" error={errors.itemId}>
          <Select id="ls-item" value={itemId} onChange={(e) => setItemId(e.target.value)}>
            <option value="">General study for this path</option>
            {p.modules.map((m) => (
              <optgroup key={m.id} label={m.title}>
                {m.items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.title}
                    {i.status === "DONE" ? " (done)" : ""}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>

        <Field
          label="What exactly will you practise? (optional)"
          htmlFor="ls-target"
          error={errors.target}
          hint={'Pick one specific sub-skill or weak spot, e.g. "writing SQL joins without looking them up". Narrow practice on a weakness improves skill faster than general study.'}
        >
          <Input id="ls-target" maxLength={200} value={target} onChange={(e) => setTarget(e.target.value)} placeholder="One sub-skill or weakness" />
        </Field>

        <div className="space-y-2">
          <p className="text-sm font-medium">How did you learn?</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Activity">
            {ACTIVITIES.map((a) => (
              <button
                key={a.value}
                type="button"
                role="radio"
                aria-checked={activity === a.value}
                onClick={() => setActivity(a.value)}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                  activity === a.value ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted hover:text-fg",
                )}
              >
                {a.label}
              </button>
            ))}
          </div>
          <p className="text-[13px] text-muted">
            {act.hint}{" "}
            {act.active
              ? "This is active practice - the kind that builds skill fastest."
              : "Passive input is useful, but pair it with recall or practice so it sticks."}
          </p>
          {errors.activity && (
            <p role="alert" className="text-[13px] text-danger">
              {errors.activity}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Field label="Minutes" htmlFor="ls-min" error={errors.minutes}>
            <Input id="ls-min" type="number" inputMode="numeric" min={1} max={720} value={mins} onChange={(e) => setMins(e.target.value)} className="max-w-32" />
          </Field>
          <Stopwatch onUse={(m) => setMins(String(Math.min(720, m)))} />
        </div>

        <Field label="What I learned" htmlFor="ls-learned" error={errors.whatLearned} hint="Writing it in your own words is a quick recall exercise.">
          <Textarea id="ls-learned" maxLength={1000} className="min-h-24" value={learned} onChange={(e) => setLearned(e.target.value)} />
        </Field>
        <Field label="What I struggled with (optional)" htmlFor="ls-struggle" error={errors.struggledWith} hint="Struggles show up on the path page so you can review them.">
          <Textarea id="ls-struggle" maxLength={500} className="min-h-20" value={struggled} onChange={(e) => setStruggled(e.target.value)} />
        </Field>
        <div className="space-y-1.5">
          <p className="text-sm font-medium">How hard was it?</p>
          <Segmented label="Difficulty" size="sm" value={difficulty} onChange={setDifficulty} options={DIFFICULTY} />
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <Button asChild variant="ghost">
            <Link to={`/academy/paths/${id}`}>Cancel</Link>
          </Button>
          <Button variant="accent" loading={saving} onClick={save}>
            Save session
          </Button>
        </div>
      </Card>
      <Note>Logged time shows effort, not mastery. Your level changes only through module checks.</Note>
    </div>
  );
}
