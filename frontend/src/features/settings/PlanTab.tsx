import { useQuery } from "@tanstack/react-query";
import { Check, Info } from "lucide-react";
import { http } from "@/lib/api";
import type { BillingMe, PlanInfo } from "@/lib/types";
import { dateLabel, label } from "@/lib/format";
import { Card, Pill } from "@/components/ui/misc";
import { Note } from "@/components/layout/Shared";
import { cn } from "@/lib/utils";
import { Section, TabError, TabSkeleton } from "./shared";

const FEATURE_LABELS: Record<string, string> = {
  ADVANCED_ANALYTICS: "Advanced analytics",
  AI_COACH_LLM: "AI coach (when a model is configured)",
  AI_QUIZ: "AI practice quizzes",
  UNLIMITED_PATHS: "Unlimited learning paths",
  GROUPS_PLUS: "More accountability groups",
};

const featureLabel = (f: string) => FEATURE_LABELS[f] ?? label(f);

export function PlanTab() {
  const me = useQuery({ queryKey: ["settings", "billing"], queryFn: () => http.get<BillingMe>("/billing/me") });
  const plans = useQuery({ queryKey: ["settings", "plans"], queryFn: () => http.get<PlanInfo[]>("/billing/plans") });

  if (me.isLoading || plans.isLoading) return <TabSkeleton />;
  if (me.isError || !me.data) return <TabError error={me.error} onRetry={() => me.refetch()} />;
  if (plans.isError || !plans.data) return <TabError error={plans.error} onRetry={() => plans.refetch()} />;

  const current = plans.data.find((p) => p.code === me.data.plan);
  const sub = me.data.subscription;

  return (
    <div className="space-y-6">
      <Section title="Your plan" action={<Pill className="bg-accent-soft text-accent-strong">{current?.name ?? label(me.data.plan)}</Pill>}>
        {current && <p className="text-sm text-muted">{current.description}</p>}
        {me.data.features.length > 0 ? (
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {me.data.features.map((f) => (
              <li key={f} className="flex items-center gap-2 text-sm">
                <Check className="size-4 shrink-0 text-success" aria-hidden /> {featureLabel(f)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm">You have every core feature. Nothing essential is locked.</p>
        )}
        {sub && (
          <Note className="mt-4">
            {label(sub.status)} since {dateLabel(sub.startedAt)}
            {sub.renewsAt ? ` · renews ${dateLabel(sub.renewsAt)}` : ""}
            {sub.provider === "MANUAL" ? " · assigned by an administrator" : ""}
          </Note>
        )}
      </Section>

      {!me.data.billingLive && (
        <div className="flex items-start gap-3 rounded-3xl border border-border bg-info-soft p-5 text-sm">
          <Info className="mt-0.5 size-5 shrink-0 text-info" aria-hidden />
          <div>
            <p className="font-semibold">Payments aren't live yet.</p>
            <p className="mt-1 text-muted">
              There's nothing to buy here today. Plans are assigned by an administrator. Core features - goals, planning, deep
              focus, habits, time, journal, reviews, the rules-based coach and data export - are free forever.
            </p>
          </div>
        </div>
      )}

      <div>
        <h2 className="mb-3 text-[15px] font-semibold">All plans</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {plans.data.map((p) => {
            const isCurrent = p.code === me.data.plan;
            return (
              <Card key={p.code} className={cn("p-5", isCurrent && "border-accent ring-1 ring-accent")}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold">{p.name}</h3>
                  {isCurrent && <Pill className="bg-accent text-accent-fg">Current</Pill>}
                </div>
                <p className="mt-1 text-sm text-muted">{p.description}</p>
                {p.features.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-center gap-2 text-sm">
                        <Check className="size-3.5 shrink-0 text-success" aria-hidden /> {featureLabel(f)}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
