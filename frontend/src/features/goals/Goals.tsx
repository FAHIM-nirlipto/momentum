import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Compass, Flag, Lock, Plus, Target } from "lucide-react";
import { http } from "@/lib/api";
import type { Goal, GoalList, GoalStatus } from "@/lib/types";
import { LEVEL_LABELS, PACE_LABELS, label } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, ErrorState, PageHeader, Pill, ProgressBar, Segmented, Select, Skeleton } from "@/components/ui/misc";
import { Note } from "@/components/layout/Shared";
import { cn } from "@/lib/utils";
import { GoalFormDialog, LEVELS, daysLeftText } from "./GoalForm";

type Filter = "ACTIVE" | "PAUSED" | "COMPLETED" | "DROPPED" | "ALL";
type ViewMode = "tree" | "list";

const STATUS_TONE: Record<GoalStatus, string> = {
  ACTIVE: "bg-accent-soft text-accent-strong",
  PAUSED: "bg-surface-2 text-muted",
  COMPLETED: "bg-success-soft text-success",
  DROPPED: "bg-surface-2 text-muted",
  ARCHIVED: "bg-surface-2 text-muted",
};

export default function Goals() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<ViewMode>("tree");
  const [filter, setFilter] = useState<Filter>("ACTIVE");
  const [creating, setCreating] = useState(false);

  const list = useQuery({ queryKey: ["goals"], queryFn: () => http.get<GoalList>("/goals") });
  const tree = useQuery({ queryKey: ["goals", "tree"], queryFn: () => http.get<Goal[]>("/goals/tree"), enabled: mode === "tree" });

  const matches = (g: Goal) => filter === "ALL" || g.status === filter;

  const grouped = useMemo(() => {
    const goals = (list.data?.goals ?? []).filter(matches);
    return LEVELS.map((level) => ({ level, goals: goals.filter((g) => g.level === level) })).filter((x) => x.goals.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data, filter]);

  const loading = list.isPending || (mode === "tree" && tree.isPending);
  const error = list.isError || (mode === "tree" && tree.isError);
  const total = list.data?.goals.length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Direction"
        title="Goals"
        description="From your life vision down to this week's outcome. Each level gives the one below it a reason."
        actions={
          <Button variant="accent" onClick={() => setCreating(true)}>
            <Plus /> New goal
          </Button>
        }
      />

      {list.data?.focusHint && (
        <Card className="flex items-start gap-3 bg-info-soft p-4">
          <Compass className="mt-0.5 size-5 shrink-0 text-info" aria-hidden />
          <p className="text-sm">{list.data.focusHint}</p>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<ViewMode>
          label="View"
          value={mode}
          onChange={setMode}
          options={[
            { value: "tree", label: "Hierarchy" },
            { value: "list", label: "By level" },
          ]}
        />
        <div className="w-44">
          <Select aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className="h-10 text-sm">
            <option value="ACTIVE">Active</option>
            <option value="PAUSED">Paused</option>
            <option value="COMPLETED">Completed</option>
            <option value="DROPPED">Dropped</option>
            <option value="ALL">All statuses</option>
          </Select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-3xl" />
          <Skeleton className="h-24 rounded-3xl" />
          <Skeleton className="h-24 rounded-3xl" />
        </div>
      ) : error ? (
        <Card>
          <ErrorState
            message="We couldn't load your goals."
            onRetry={() => {
              void list.refetch();
              if (mode === "tree") void tree.refetch();
            }}
          />
        </Card>
      ) : total === 0 ? (
        <Card>
          <EmptyState
            icon={<Target />}
            title="No goals yet"
            description="Start with a vision of who you want to become, or simply one goal for this year. Fewer goals usually means more progress."
            action={
              <Button variant="accent" onClick={() => setCreating(true)}>
                <Plus /> Create your first goal
              </Button>
            }
          />
        </Card>
      ) : mode === "tree" ? (
        <TreeView roots={tree.data ?? []} matches={matches} onEmpty={() => setFilter("ALL")} filter={filter} />
      ) : grouped.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Target />}
            title={`No ${label(filter).toLowerCase()} goals`}
            action={
              <Button variant="outline" size="sm" onClick={() => setFilter("ALL")}>
                Show all
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {grouped.map(({ level, goals }) => (
            <section key={level} className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{LEVEL_LABELS[level]}</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {goals.map((g) => (
                  <GoalRow key={g.id} goal={g} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <Note>
        Progress is the average of a goal's milestones, tasks and sub-goals (or a value you set). Pace compares progress with the time
        elapsed between start and target date.
      </Note>

      <GoalFormDialog open={creating} onOpenChange={setCreating} onSaved={(g) => navigate(`/goals/${g.id}`)} />
    </div>
  );
}

// ---------------------------------------------------------------- row

function GoalRow({ goal: g, compact }: { goal: Goal; compact?: boolean }) {
  const pace = PACE_LABELS[g.pace];
  const left = daysLeftText(g);
  // goal-gradient: the last stretch is where the finish line becomes motivating - make it visible
  const nearFinish = g.status === "ACTIVE" && g.progress >= 75 && g.progress < 100;
  return (
    <Link
      to={`/goals/${g.id}`}
      className={cn(
        "block rounded-3xl border border-border bg-surface p-4 transition-colors hover:bg-surface-2",
        g.status !== "ACTIVE" && "opacity-80",
        compact && "rounded-2xl p-3.5",
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-muted">{LEVEL_LABELS[g.level]}</span>
        {g.status !== "ACTIVE" && <Pill className={STATUS_TONE[g.status]}>{label(g.status)}</Pill>}
        {g.status === "ACTIVE" && pace && <Pill className={pace.tone}>{pace.text}</Pill>}
        {g.blocked && (
          <Pill className="bg-warning-soft text-warning">
            <Lock className="size-3" /> Waiting
          </Pill>
        )}
      </div>
      <p className="mt-1.5 font-medium leading-snug">{g.title}</p>
      <div className="mt-3 flex items-center gap-3">
        <ProgressBar value={g.progress} label={`${g.title} progress`} />
        <span className="w-10 text-right text-xs font-semibold tabular">{g.progress}%</span>
      </div>
      {nearFinish && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-success">
          <Flag className="size-3.5" aria-hidden /> Only {100 - g.progress}% to go - the finish line is close
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        {left && <span>{left}</span>}
        {g.milestonesTotal > 0 && (
          <span>
            {g.milestonesDone}/{g.milestonesTotal} milestones
          </span>
        )}
        {g.tasksTotal > 0 && (
          <span>
            {g.tasksDone}/{g.tasksTotal} tasks
          </span>
        )}
        {g.childCount > 0 && <span>{g.childCount} sub-goals</span>}
      </div>
    </Link>
  );
}

// ---------------------------------------------------------------- tree

function TreeView({ roots, matches, filter, onEmpty }: { roots: Goal[]; matches: (g: Goal) => boolean; filter: Filter; onEmpty: () => void }) {
  // a node is visible when it or any descendant matches the filter (so the path to a match stays understandable)
  const visible = (g: Goal): boolean => matches(g) || (g.children ?? []).some(visible);
  const shown = roots.filter(visible);
  if (shown.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<Target />}
          title={`No ${label(filter).toLowerCase()} goals`}
          action={
            <Button variant="outline" size="sm" onClick={onEmpty}>
              Show all
            </Button>
          }
        />
      </Card>
    );
  }
  return (
    <ul className="space-y-3" role="tree" aria-label="Goal hierarchy">
      {shown.map((g) => (
        <TreeNode key={g.id} goal={g} depth={0} visible={visible} matches={matches} />
      ))}
    </ul>
  );
}

function TreeNode({ goal: g, depth, visible, matches }: { goal: Goal; depth: number; visible: (g: Goal) => boolean; matches: (g: Goal) => boolean }) {
  const [open, setOpen] = useState(depth < 3);
  const kids = (g.children ?? []).filter(visible);
  return (
    <li role="treeitem" aria-expanded={kids.length > 0 ? open : undefined} className="space-y-2">
      <div className="flex items-start gap-1.5">
        {kids.length > 0 ? (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-label={open ? `Collapse ${g.title}` : `Expand ${g.title}`}
            className="mt-4 shrink-0 cursor-pointer rounded-full p-1 text-muted hover:bg-surface-2 hover:text-fg"
          >
            {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          </button>
        ) : (
          <span className="w-6 shrink-0" aria-hidden />
        )}
        <div className={cn("min-w-0 flex-1", !matches(g) && "opacity-60")}>
          <GoalRow goal={g} compact={depth > 0} />
        </div>
      </div>
      {open && kids.length > 0 && (
        <ul role="group" className="ml-3 space-y-2 border-l border-border pl-2 sm:ml-4 sm:pl-4">
          {kids.map((c) => (
            <TreeNode key={c.id} goal={c} depth={depth + 1} visible={visible} matches={matches} />
          ))}
        </ul>
      )}
    </li>
  );
}
