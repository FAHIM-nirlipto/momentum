import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Plus, ShieldCheck } from "lucide-react";
import { http } from "@/lib/api";
import type { BehaviorPlan } from "@/lib/types";
import { minutes } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, ErrorState, PageHeader, Pill, Skeleton } from "@/components/ui/misc";
import { Note } from "@/components/layout/Shared";

export default function BehaviorList() {
  const q = useQuery({ queryKey: ["behavior", "plans"], queryFn: () => http.get<BehaviorPlan[]>("/behavior/plans") });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Behaviour change"
        title="Change a habit you want less of"
        description="Notice what sets it off, hide the cue, make it a little harder, make one-time changes that stick, and practise something that meets the same need."
        actions={
          <Button asChild variant="accent">
            <Link to="/behavior/new">
              <Plus aria-hidden /> Start a plan
            </Link>
          </Button>
        }
      />

      {q.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : q.isError || !q.data ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ShieldCheck />}
            title="No behaviour plans yet"
            description="Pick one thing - like late-night scrolling - and walk through nine short steps. Slips are recorded without judgement."
            action={
              <Button asChild variant="accent">
                <Link to="/behavior/new">Start a plan</Link>
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {q.data.map((p) => (
            <Link key={p.id} to={`/behavior/${p.id}`} className="block rounded-3xl border border-border bg-surface p-5 transition-colors hover:bg-surface-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{p.behavior}</p>
                  {p.habitTitle && <p className="mt-0.5 text-xs text-muted">Habit: {p.habitTitle}</p>}
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Pill className="bg-accent-soft text-accent-strong">Step {p.step} of 9</Pill>
                {p.status === "PAUSED" && <Pill className="bg-warning-soft text-warning">paused</Pill>}
                {p.supportSuggested && <Pill className="bg-info-soft text-info">support suggested</Pill>}
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-surface-2 p-2">
                  <dt className="text-[11px] text-muted">Urges let pass</dt>
                  <dd className="font-display text-xl font-semibold tabular">{p.urgesResisted7d ?? 0}</dd>
                </div>
                <div className="rounded-2xl bg-surface-2 p-2">
                  <dt className="text-[11px] text-muted">Slips</dt>
                  <dd className="font-display text-xl font-semibold tabular">{p.slips7d ?? 0}</dd>
                </div>
                <div className="rounded-2xl bg-surface-2 p-2">
                  <dt className="text-[11px] text-muted">Time on it</dt>
                  <dd className="font-display text-xl font-semibold tabular">{minutes(p.minutes7d ?? 0)}</dd>
                </div>
              </dl>
              <p className="mt-2 text-[11px] text-muted">Last 7 days, from what you recorded.</p>
            </Link>
          ))}
        </div>
      )}

      <Note>
        This is a self-help tool, not therapy or treatment. If a habit feels out of control or is hurting your health, work or relationships, talking to a
        doctor, counsellor or a support service you trust can help a lot.
      </Note>
    </div>
  );
}
