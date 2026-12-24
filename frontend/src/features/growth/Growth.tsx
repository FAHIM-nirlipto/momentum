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

/** Deterministic per-plant look (lean, pot shape, petal colour, sway phase) so the garden feels grown, not stamped. */
interface Variety {
  lean: number; // -3..3, bends the stem
  pot: 0 | 1 | 2;
  petal: string;
  flip: boolean;
  sway: string; // negative animation-delay desynchronises the sway
}

const PETALS = ["var(--chart-2)", "var(--chart-5)", "var(--chart-3)", "var(--chart-4)"];

function varietyOf(key: string): Variety {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
  return {
    lean: (h % 7) - 3,
    pot: ((h >>> 3) % 3) as 0 | 1 | 2,
    petal: PETALS[(h >>> 5) % PETALS.length],
    flip: ((h >>> 7) & 1) === 1,
    sway: `${-((h >>> 8) % 50) / 10}s`,
  };
}

/** One leaf, drawn as a rotated ellipse attached to the stem at (x, y). */
function LeafShape({ x, y, side, size, tone, back }: { x: number; y: number; side: -1 | 1; size: number; tone: 0 | 1; back?: boolean }) {
  const cx = x + side * size * 0.9;
  return (
    <ellipse
      cx={cx}
      cy={y - size * 0.25}
      rx={size}
      ry={size * 0.42}
      transform={`rotate(${side * -28} ${cx} ${y - size * 0.25})`}
      fill={tone === 0 ? "var(--success)" : "var(--chart-6)"}
      opacity={back ? 0.5 : 1}
    />
  );
}

/** Three pot shapes; colours from tokens so dark mode works. */
function Pot({ v, y }: { v: 0 | 1 | 2; y: number }) {
  const fill = ["var(--spark-soft)", "var(--surface-2)", "var(--accent-soft)"][v];
  const stroke = "var(--border)";
  return (
    <g>
      {v === 0 && <path d={`M31 ${y + 4} L69 ${y + 4} L63 115 L37 115 Z`} fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />}
      {v === 1 && <path d={`M29 ${y + 4} L71 ${y + 4} Q69 115 50 115 Q31 115 29 ${y + 4} Z`} fill={fill} stroke={stroke} strokeWidth="1.5" />}
      {v === 2 && <rect x="33" y={y + 3} width="34" height="23" rx="4" fill={fill} stroke={stroke} strokeWidth="1.5" />}
      <rect x={v === 2 ? 29 : 26} y={y - 2} width={v === 2 ? 42 : 48} height="7.5" rx="3.5" fill={fill} stroke={stroke} strokeWidth="1.5" />
      <ellipse cx="50" cy={y - 1} rx={v === 2 ? 15 : 17} ry="2.6" fill="var(--warning)" opacity="0.5" />
    </g>
  );
}

/** Hand-drawn plant: stage 0 (seed) .. 5 (flowering), with gentle sway and per-plant variety. */
function PlantSvg({ stage, watered, title, variety }: { stage: number; watered?: boolean; title: string; variety: Variety }) {
  const s = Math.max(0, Math.min(5, Math.round(stage)));
  const gid = `glow-${useId().replace(/:/g, "")}`;
  const groundY = 88;
  const heights = [0, 18, 32, 46, 56, 64];
  const top = groundY - heights[s];
  const lean = variety.lean;
  const tipX = 50 + lean;
  const first: -1 | 1 = variety.flip ? 1 : -1;
  // leaf pairs per stage: [yOffsetFromSoil, size]
  const leaves: [number, number][] =
    s === 2 ? [[10, 8], [20, 7]]
      : s === 3 ? [[9, 10], [20, 9], [31, 7.5]]
        : s === 4 ? [[9, 10.5], [21, 9.5], [33, 8], [43, 6.5]]
          : s === 5 ? [[9, 11], [21, 10], [34, 8.5], [45, 7]]
            : [];

  return (
    <svg viewBox="0 0 100 120" role="img" aria-label={`${title}: ${STAGES[s].toLowerCase()}${watered ? ", watered today" : ""}`} className="h-full w-full">
      <defs>
        <radialGradient id={gid} cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor="var(--info)" stopOpacity="0.3" />
          <stop offset="100%" stopColor="var(--info)" stopOpacity="0" />
        </radialGradient>
      </defs>
      {watered && <circle cx="50" cy="58" r="50" fill={`url(#${gid})`} />}

      <Pot v={variety.pot} y={groundY} />

      {/* seed: planted, with the first crack showing */}
      {s === 0 && (
        <g>
          <ellipse cx="50" cy={groundY - 4} rx="4.2" ry="3" fill="var(--warning)" />
          <path d={`M50 ${groundY - 7} Q49 ${groundY - 10} 51.5 ${groundY - 12}`} stroke="var(--success)" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
      )}

      {s >= 1 && (
        <g className="plant-sway" style={{ animationDelay: variety.sway }}>
          {/* stem */}
          <path
            d={`M50 ${groundY} C ${50 - lean * 2.2} ${groundY - heights[s] * 0.38}, ${50 + lean * 2.2} ${groundY - heights[s] * 0.72}, ${tipX} ${top}`}
            stroke="var(--success)"
            strokeWidth={s >= 3 ? 2.8 : 2.1}
            fill="none"
            strokeLinecap="round"
          />
          {/* depth: a quieter back layer from stage 3 */}
          {s >= 3 && (
            <>
              <LeafShape x={50} y={groundY - 15} side={first} size={8} tone={1} back />
              <LeafShape x={50} y={groundY - 26} side={(-first) as -1 | 1} size={7} tone={0} back />
            </>
          )}
          {leaves.map(([dy, size], i) => {
            const side = (i % 2 === 0 ? first : -first) as -1 | 1;
            return (
              <g key={i}>
                <LeafShape x={50} y={groundY - dy} side={side} size={size} tone={(i % 2) as 0 | 1} />
                {s >= 3 && <LeafShape x={50} y={groundY - dy - 3} side={(-side) as -1 | 1} size={size * 0.8} tone={((i + 1) % 2) as 0 | 1} />}
              </g>
            );
          })}
          {/* sprout: two cotyledons */}
          {s === 1 && (
            <>
              <LeafShape x={tipX} y={top + 3} side={-1} size={6} tone={0} />
              <LeafShape x={tipX} y={top + 3} side={1} size={6} tone={1} />
              <circle cx={tipX} cy={top - 1} r="1.6" fill="var(--success)" />
            </>
          )}
          {/* young tip leaves */}
          {s === 2 && (
            <>
              <LeafShape x={tipX} y={top + 4} side={-1} size={4.5} tone={1} />
              <LeafShape x={tipX} y={top + 4} side={1} size={4.5} tone={0} />
            </>
          )}
          {s === 3 && <LeafShape x={tipX} y={top + 2} side={first} size={5} tone={0} />}
          {/* bud */}
          {s === 4 && (
            <g>
              <ellipse cx={tipX} cy={top - 4} rx="4.5" ry="6.5" fill="var(--spark-soft)" stroke="var(--spark)" strokeWidth="1.5" />
              <path d={`M${tipX - 4} ${top - 1} Q${tipX} ${top + 3} ${tipX + 4} ${top - 1}`} fill="var(--success)" />
            </g>
          )}
          {/* flower, plus a side bud still to open */}
          {s === 5 && (
            <g>
              {[0, 60, 120, 180, 240, 300].map((a) => (
                <ellipse key={a} cx={tipX} cy={top - 9} rx="4.4" ry="8" fill={variety.petal} opacity="0.92" transform={`rotate(${a} ${tipX} ${top - 2})`} />
              ))}
              <circle cx={tipX} cy={top - 2} r="3.8" fill="var(--warning)" />
              <path d={`M${tipX} ${top + 16} Q${tipX - first * 10} ${top + 11} ${tipX - first * 12} ${top + 4}`} stroke="var(--success)" strokeWidth="1.8" fill="none" strokeLinecap="round" />
              <ellipse cx={tipX - first * 12} cy={top + 2} rx="3" ry="4.4" fill="var(--spark-soft)" stroke="var(--spark)" strokeWidth="1.2" />
            </g>
          )}
          {/* dew on the leaves after watering */}
          {watered && s >= 2 && (
            <>
              <circle className="dew" cx={50 - first * 9} cy={groundY - 22} r="1.6" fill="var(--info)" />
              <circle className="dew" cx={50 + first * 7} cy={groundY - 12} r="1.3" fill="var(--info)" style={{ animationDelay: "1.1s" }} />
            </>
          )}
        </g>
      )}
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
              {g.garden.map((p, i) => (
                <li key={p.type + p.id}>
                  <PlantCard p={p} index={i} />
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
            {STAGES.map((s, i) => (
              <span key={s} className="flex items-center gap-1.5">
                {i > 0 && <span aria-hidden>&rarr;</span>}
                <span>{s}</span>
              </span>
            ))}
            <span className="ml-3 flex items-center gap-1">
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

function PlantCard({ p, index }: { p: Plant; index: number }) {
  const to = p.type === "HABIT" ? `/habits/${p.id}` : `/academy/paths/${p.id}`;
  const stage = Math.max(0, Math.min(5, p.stage));
  const variety = varietyOf(p.type + p.id);
  return (
    <Link
      to={to}
      className={cn(
        "plant-pop group flex h-full flex-col items-center rounded-2xl border border-border bg-gradient-to-b from-surface to-surface-2/60 p-3 text-center transition-all hover:-translate-y-0.5 hover:shadow-md",
        p.watered && "border-info/40",
      )}
      style={{ animationDelay: `${Math.min(index, 14) * 50}ms` }}
    >
      <div className="h-32 w-28 transition-transform duration-300 group-hover:scale-105">
        <PlantSvg stage={stage} watered={p.watered} title={p.title} variety={variety} />
      </div>
      <span className="mb-1 mt-0.5 flex gap-1" aria-hidden>
        {STAGES.map((_, i) => (
          <span key={i} className={cn("size-1.5 rounded-full", i <= stage ? "bg-success" : "bg-border")} />
        ))}
      </span>
      <p className="line-clamp-2 text-sm font-medium">{p.title}</p>
      <p className="text-xs text-muted">
        {p.type === "HABIT" ? "Habit" : "Skill"} · {STAGES[stage]}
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
