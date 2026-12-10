import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Clock, ExternalLink, Layers } from "lucide-react";
import { http } from "@/lib/api";
import type { SkillTrack } from "@/lib/types";
import { label, minutes } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, ErrorState, PageHeader, Pill, Skeleton } from "@/components/ui/misc";
import { Note } from "@/components/layout/Shared";
import { KindIcon, LEVELS, NewPathForm, kindLabel } from "./academyUi";

export default function TrackDetail() {
  const { code = "" } = useParams();
  const nav = useNavigate();
  const q = useQuery({ queryKey: ["academy", "track", code], queryFn: () => http.get<SkillTrack>(`/academy/tracks/${code}`), staleTime: 5 * 60_000 });

  if (q.isLoading)
    return (
      <div className="space-y-4">
        <Skeleton className="h-20" />
        <Skeleton className="h-96" />
      </div>
    );
  if (q.isError || !q.data) return <ErrorState message="We couldn't load this track." onRetry={() => q.refetch()} />;
  const t = q.data;
  const modules = t.content?.modules ?? [];

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link to="/academy">
          <ArrowLeft aria-hidden /> Academy
        </Link>
      </Button>
      <PageHeader eyebrow={label(t.category)} title={t.title} description={t.summary} />
      <div className="flex flex-wrap gap-2 text-sm text-muted">
        <span className="inline-flex items-center gap-1">
          <Clock className="size-4" aria-hidden /> About {t.estHours} hours
        </span>
        <span className="inline-flex items-center gap-1">
          <Layers className="size-4" aria-hidden /> {modules.length} modules
        </span>
      </div>
      {t.prerequisites && (
        <Card className="p-5">
          <p className="text-sm font-semibold">Before you start</p>
          <p className="mt-1 text-sm text-muted">{t.prerequisites}</p>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <ol className="space-y-4">
          {modules.map((m, i) => (
            <li key={i}>
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-muted">Module {i + 1}</p>
                    <h2 className="font-semibold">{m.title}</h2>
                  </div>
                  <Pill className="bg-accent-soft text-accent-strong">{LEVELS[m.level] ?? `Level ${m.level}`}</Pill>
                </div>
                {m.summary && <p className="mt-2 text-sm text-muted">{m.summary}</p>}
                {m.items.length > 0 && (
                  <ul className="mt-4 space-y-2">
                    {m.items.map((it, j) => (
                      <li key={j} className="flex gap-3 rounded-2xl bg-surface-2 px-3 py-2.5 text-sm">
                        <span className="mt-0.5 text-muted" title={kindLabel(it.kind)}>
                          <KindIcon kind={it.kind} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                            <span className="font-medium">{it.title}</span>
                            <span className="text-xs text-muted">
                              {kindLabel(it.kind)}
                              {it.estMinutes ? ` - ${minutes(it.estMinutes)}` : ""}
                            </span>
                          </div>
                          {it.detail && <p className="mt-0.5 text-muted">{it.detail}</p>}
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
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {m.checks.length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold text-muted">You can check yourself on</p>
                    <ul className="mt-1 space-y-1 text-sm">
                      {m.checks.map((c, k) => (
                        <li key={k} className="flex gap-2">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                          {c}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ol>

        <div className="lg:sticky lg:top-6 lg:self-start">
          <Card className="space-y-3 p-5">
            <h2 className="font-semibold">Start this path</h2>
            <p className="text-sm text-muted">
              Modules at or below your current level are added as done (not mastered - you can still check yourself). Modules above your target are left out.
            </p>
            <NewPathForm
              trackCode={t.code}
              defaultTitle={t.title}
              onCreated={(p) => {
                toast.success("Path created. Your first step is ready.");
                nav(`/academy/paths/${p.id}`);
              }}
            />
          </Card>
          <Note className="mt-3">Resource links open external sites in a new tab. Estimated hours are rough guides - everyone learns at a different pace.</Note>
        </div>
      </div>
    </div>
  );
}
