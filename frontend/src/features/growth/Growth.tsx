import { useId } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Droplets,
  Flag,
  Hammer,
  Hourglass,
  Leaf,
  Lock,
  Mountain,
  RefreshCw,
  Sprout,
  Target,
  Timer,
  Trophy,
  Waves,
  Wind,
  type LucideIcon,
} from "lucide-react";
import { http, errorMessage } from "@/lib/api";
import type { Growth as GrowthData } from "@/lib/types";
import { label, minutes, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, Pill, ProgressBar, Skeleton } from "@/components/ui/misc";
import { Note, StatTile } from "@/components/layout/Shared";

const STAGES = ["Seed", "Sprout", "Small plant", "Leafy", "Budding", "Flowering"];

const ICONS: Record<string, LucideIcon> = {
  timer: Timer,
  hourglass: Hourglass,
  mountain: Mountain,
  waves: Waves,
  sprout: Sprout,
  refresh: RefreshCw,
  leaf: Leaf,
  compass: Compass,
  flag: Flag,
  trophy: Trophy,
  hammer: Hammer,
  check: CheckCircle2,
  clock: Clock,
  calendar: Calendar,
  wind: Wind,
};

type Plant = GrowthData["garden"][number];

// ---------------------------------------------------------------- the plant drawing

/** One leaf, drawn as a rotated ellipse attached to the stem at (x, y). */
function LeafShape({ x, y, side, size, tone }: { x: number; y: number; side: -1 | 1; size: number; tone: 0 | 1 }) {
  const cx = x + side * size * 0.9;
  return (
    <ellipse
      cx={cx}
      cy={y - size * 0.25}
      rx={size}
      ry={size * 0.42}
      transform={`rotate(${side * -28} ${cx} ${y - size * 0.25})`}
      fill={tone === 0 ? "var(--success)" : "var(--chart-6)"}
    />
  );
}

/** Hand-drawn plant: stage 0 (seed) .. 5 (flowering). Colours from tokens so dark mode works. */
function PlantSvg({ stage, watered, title }: { stage: number; watered?: boolean; title: string }) {
  const s = Math.max(0, Math.min(5, Math.round(stage)));
  const gid = `glow-${useId().replace(/:/g, "")}`;
  const soilY = 92;
  const heights = [0, 14, 26, 38, 48, 54];
  const top = soilY - heights[s];
  // leaf pairs per stage: [yOffsetFromSoil, size]
  const leaves: [number, number][] =
    s === 1 ? [[11, 5]] : s === 2 ? [[10, 7], [20, 6]] : s === 3 ? [[10, 9], [21, 8], [31, 6.5]] : s >= 4 ? [[10, 10], [22, 9], [33, 7.5], [42, 6]] : [];

  return (
    <svg viewBox="0 0 100 120" role="img" aria-label={`${title}: ${STAGES[s].toLowerCase()}${watered ? ", watered today" : ""}`} className="h-full w-full">
      <defs>
        <radialGradient id={gid} cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor="var(--info)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="var(--info)" stopOpacity="0" />
        </radialGradient>
      </defs>
      {watered && <circle cx="50" cy="62" r="48" fill={`url(#${gid})`} />}

      {/* stem + leaves */}
      {s >= 1 && (
        <g>
          <path
            d={`M50 ${soilY} C ${s >= 3 ? 47 : 49} ${soilY - heights[s] * 0.4}, ${s >= 3 ? 53 : 51} ${soilY - heights[s] * 0.7}, 50 ${top}`}
            stroke="var(--success)"
            strokeWidth={s >= 3 ? 2.6 : 2}
            fill="none"
            strokeLinecap="round"
          />
          {leaves.map(([dy, size], i) => (
            <g key={i}>
              <LeafShape x={50} y={soilY - dy} side={i % 2 === 0 ? -1 : 1} size={size} tone={(i % 2) as 0 | 1} />
              {s >= 2 && <LeafShape x={50} y={soilY - dy - 3} side={i % 2 === 0 ? 1 : -1} size={size * 0.8} tone={((i + 1) % 2) as 0 | 1} />}
            </g>
          ))}
          {s === 1 && (
            <>
              <LeafShape x={50} y={top + 2} side={-1} size={4.5} tone={0} />
              <LeafShape x={50} y={top + 2} side={1} size={4.5} tone={1} />
            </>
          )}
        </g>
      )}

      {/* bud */}
      {s === 4 && (
        <g>
          <ellipse cx="50" cy={top - 4} rx="4.5" ry="6.5" fill="var(--spark-soft)" stroke="var(--spark)" strokeWidth="1.5" />
          <path d={`M46 ${top - 1} Q50 ${top + 3} 54 ${top - 1}`} fill="var(--success)" />
        </g>
      )}

      {/* flower */}
      {s === 5 && (
        <g>
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cx="50" cy={top - 9} rx="4.2" ry="7.5" fill="var(--spark)" opacity="0.9" transform={`rotate(${a} 50 ${top - 2})`} />
          ))}
          <circle cx="50" cy={top - 2} r="3.6" fill="var(--warning)" />
        </g>
      )}

      {/* soil + pot */}
      <ellipse cx="50" cy={soilY} rx="22" ry="3.5" fill="var(--warning)" opacity="0.45" />
      {s === 0 && <ellipse cx="50" cy={soilY - 2.5} rx="4" ry="2.8" fill="var(--warning)" />}
      <path d={`M28 ${soilY} L72 ${soilY} L66 116 L34 116 Z`} fill="var(--surface-2)" stroke="var(--border)" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="25" y={soilY - 1} width="50" height="7" rx="3" fill="var(--surface-2)" stroke="var(--border)" strokeWidth="1.5" />
    </svg>
  );
}

// ---------------------------------------------------------------- screen

export default function Growth() {
  const q = useQuery({ queryKey: ["growth"], queryFn: () => http.get<GrowthData>("/growth") });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Growth"
        title="Your growth garden"
        description="Every habit and skill is a plant. Real repetitions help it grow - missed days never shrink it."
      />
      {q.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-32 rounded-3xl" />
          <Skeleton className="h-72 rounded-3xl" />
        </div>
      ) : q.isError || !q.data ? (
        <Card>
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        </Card>
      ) : (
        <GrowthView g={q.data} />
      )}
    </div>
  );
}

function GrowthView({ g }: { g: GrowthData }) {
  const span = Math.max(1, g.nextLevelXp - g.levelStartXp);
  const into = g.xp - g.levelStartXp;
  const ch = g.weeklyChallenge;
  const earned = g.achievements.filter((a) => a.earnedAt).length;

  return (
    <div className="space-y-6">
      {!g.enabled && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface-2 p-4 text-sm">
          <p className="flex-1">
            Gamification is off, so levels, XP and achievements are hidden elsewhere in the app. Your garden still shows how your habits and skills are
            growing.
          </p>
          <Button asChild size="sm" variant="outline">
            <Link to="/settings">Settings</Link>
          </Button>
        </div>
      )}

      {/* Garden */}
      <Card className="overflow-hidden">
        <CardHeader title="Garden" description="Habits grow with repetitions, skills grow as you finish items and master modules." />
        <div className="p-5">
          {g.garden.length === 0 ? (
            <EmptyState
              icon={<Sprout />}
              title="Nothing planted yet"
              description="Create a habit or start a learning path - it appears here as a seed."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button asChild variant="accent">
                    <Link to="/habits/new">Plant a habit</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link to="/academy">Start a skill</Link>
                  </Button>
                </div>
              }
            />
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {g.garden.map((p) => (
                <li key={p.type + p.id}>
                  <PlantCard p={p} />
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            {STAGES.map((s, i) => (
              <span key={s}>
                {i} {s}
              </span>
            ))}
            <span className="flex items-center gap-1">
              <Droplets className="size-3.5 text-info" /> watered today
            </span>
          </div>
        </div>
      </Card>

      {g.enabled && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr]">
          <Card className="p-5">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Level</p>
                <p className="font-display text-5xl font-semibold tabular">{g.level}</p>
              </div>
              <div className="text-right text-sm">
                <p className="font-semibold tabular">{g.xp} XP</p>
                <p className="text-muted">+{g.xpThisWeek} in the last 7 days</p>
              </div>
            </div>
            <ProgressBar value={(into / span) * 100} className="mt-4 h-3" label="Progress to next level" />
            <p className="mt-1.5 text-xs text-muted tabular">
              {into} / {span} XP to level {g.level + 1}
            </p>
            {g.xpByKind.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {g.xpByKind.map((k) => (
                  <li key={k.kind}>
                    <Pill className="bg-surface-2 text-muted">
                      {label(k.kind)} {k.xp}
                    </Pill>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Target className="size-4 text-accent-strong" />
              <p className="text-sm font-semibold">This week's personal challenge</p>
            </div>
            <p className="mt-2 font-display text-xl font-semibold">{ch.title}</p>
            <ProgressBar value={ch.target ? (ch.progress / ch.target) * 100 : 0} className="mt-3 h-3" label="Weekly challenge progress" />
            <p className="mt-1.5 text-sm tabular text-muted">
              {minutes(ch.progress)} of {minutes(ch.target)}
              {ch.progress >= ch.target ? " - done, nicely paced." : ""}
            </p>
            <Note className="mt-3">The target is based on your own average, not anyone else's: {ch.basis}</Note>
          </Card>
        </div>
      )}

      {/* Personal bests */}
      <Card>
        <CardHeader title="Personal bests" description="Only compared with yourself." />
        <div className="grid grid-cols-2 gap-3 p-5 lg:grid-cols-5">
          <StatTile label="Longest session" value={minutes(g.personalBests.longestFocusMinutes)} />
          <StatTile label="Best focus day" value={minutes(g.personalBests.bestFocusDayMinutes)} />
          <StatTile label="Best focus week" value={minutes(g.personalBests.bestFocusWeekMinutes)} />
          <StatTile label="Total in focus sessions" value={`${g.personalBests.totalFocusHours} h`} />
          <StatTile label="Habit repetitions" value={g.personalBests.habitRepetitions} />
        </div>
      </Card>

      {/* Achievements */}
      {g.enabled && (
        <Card>
          <CardHeader title="Achievements" description={`${earned} of ${g.achievements.length} earned`} />
          <ul className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {g.achievements.map((a) => {
              const Icon = ICONS[a.icon] ?? Award;
              const got = !!a.earnedAt;
              return (
                <li key={a.code} className={cn("flex gap-3 rounded-2xl border border-border p-4", got ? "bg-surface" : "bg-surface-2/50")}>
                  <div
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-2xl",
                      got ? "bg-spark-soft text-spark" : "bg-surface-2 text-muted opacity-60",
                    )}
                  >
                    {got ? <Icon className="size-5" /> : <Lock className="size-4" />}
                  </div>
                  <div className="min-w-0">
                    <p className={cn("text-sm font-semibold", !got && "text-muted")}>{a.title}</p>
                    <p className="text-xs text-muted">{a.description}</p>
                    {got && <p className="mt-0.5 text-xs text-accent-strong">Earned {shortDate(a.earnedAt)}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Note>{g.note} There are no leaderboards - your garden is yours alone.</Note>
    </div>
  );
}

function PlantCard({ p }: { p: Plant }) {
  const to = p.type === "HABIT" ? `/habits/${p.id}` : `/academy/paths/${p.id}`;
  return (
    <Link
      to={to}
      className={cn(
        "flex h-full flex-col items-center rounded-2xl border border-border bg-surface p-3 text-center transition-colors hover:bg-surface-2",
        p.watered && "border-info/40",
      )}
    >
      <div className="h-28 w-24">
        <PlantSvg stage={p.stage} watered={p.watered} title={p.title} />
      </div>
      <p className="mt-1 line-clamp-2 text-sm font-medium">{p.title}</p>
      <p className="text-xs text-muted">
        {p.type === "HABIT" ? "Habit" : "Skill"} · {STAGES[Math.max(0, Math.min(5, p.stage))]}
      </p>
      <p className="mt-0.5 text-xs text-muted tabular">
        {p.type === "HABIT"
          ? `${p.repetitions ?? 0} reps${p.consistency !== undefined ? ` · ${p.consistency}% kept` : ""}`
          : `${p.itemsDone ?? 0} items · ${p.modulesMastered ?? 0} mastered`}
      </p>
      {p.watered && (
        <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-info">
          <Droplets className="size-3.5" /> Watered today
        </span>
      )}
    </Link>
  );
}
