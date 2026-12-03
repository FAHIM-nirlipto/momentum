import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { errorMessage, http } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import { KIND_LABELS, addDays, dateLabel, isoDate, minutes, mondayOf, shortDate, timeAgo } from "@/lib/format";
import type { DayReport, TimeAudit as TimeAuditT, WeekReport } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/input";
import { Card, CardHeader, ErrorState, PageHeader, Segmented, Skeleton } from "@/components/ui/misc";
import { Note, StatTile } from "@/components/layout/Shared";

type Period = "DAY" | "WEEK";

interface AuditForm {
  whereItWent: string;
  meaningful: string;
  unnecessary: string;
  changeNext: string;
}

const EMPTY: AuditForm = { whereItWent: "", meaningful: "", unnecessary: "", changeNext: "" };

function fromAudit(a: TimeAuditT | null | undefined): AuditForm {
  return a
    ? { whereItWent: a.whereItWent ?? "", meaningful: a.meaningful ?? "", unnecessary: a.unnecessary ?? "", changeNext: a.changeNext ?? "" }
    : EMPTY;
}

export default function TimeAudit() {
  const { date: param } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const today = isoDate();
  const period: Period = search.get("period")?.toUpperCase() === "WEEK" ? "WEEK" : "DAY";
  const raw = param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : today;
  const date = period === "WEEK" ? mondayOf(raw) : raw;

  const go = (d: string, p: Period) => navigate(`/time/audit/${p === "WEEK" ? mondayOf(d) : d}${p === "WEEK" ? "?period=WEEK" : ""}`, { replace: true });
  const step = period === "WEEK" ? 7 : 1;
  const atEnd = period === "WEEK" ? date >= mondayOf(today) : date >= today;

  const day = useQuery({
    queryKey: ["time", "day", date],
    queryFn: () => http.get<DayReport>(`/time/report/day/${date}`),
    enabled: period === "DAY",
  });
  const week = useQuery({
    queryKey: ["time", "week", date],
    queryFn: () => http.get<WeekReport>(`/time/report/week/${date}`),
    enabled: period === "WEEK",
  });
  const q = period === "DAY" ? day : week;
  const audit = period === "DAY" ? day.data?.audit : week.data?.audit;

  const [form, setForm] = useState<AuditForm>(EMPTY);
  const [dirty, setDirty] = useState(false);
  // prefill from the saved audit whenever the period/date (or the saved audit) changes, unless the user is typing
  useEffect(() => {
    setDirty(false);
  }, [period, date]);
  useEffect(() => {
    if (!dirty) setForm(fromAudit(audit));
  }, [audit, dirty, period, date]);

  const save = useAction<void, TimeAuditT>(
    () =>
      http.put<TimeAuditT>(`/time/audits/${period}/${date}`, {
        whereItWent: form.whereItWent.trim() || null,
        meaningful: form.meaningful.trim() || null,
        unnecessary: form.unnecessary.trim() || null,
        changeNext: form.changeNext.trim() || null,
      }),
    {
      invalidate: [["time"], ["growth"], ["dashboard"]],
      success: "Audit saved",
    },
  );

  const set = (k: keyof AuditForm) => (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDirty(true);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  const next = period === "WEEK" ? "next week" : "tomorrow";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Time audit"
        title={period === "WEEK" ? `Week of ${shortDate(date)}` : dateLabel(date)}
        description="A few honest minutes of reflection. No scores - just noticing and choosing one change."
        actions={
          <Button asChild variant="ghost">
            <Link to="/time">
              <ArrowLeft /> Time
            </Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Period>
          label="Period"
          value={period}
          onChange={(p) => go(raw, p)}
          options={[
            { value: "DAY", label: "Day" },
            { value: "WEEK", label: "Week" },
          ]}
        />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label={period === "WEEK" ? "Previous week" : "Previous day"} onClick={() => go(addDays(date, -step), period)}>
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon" aria-label={period === "WEEK" ? "Next week" : "Next day"} disabled={atEnd} onClick={() => go(addDays(date, step), period)}>
            <ChevronRight />
          </Button>
          {!atEnd && (
            <Button variant="ghost" size="sm" onClick={() => go(today, period)}>
              {period === "WEEK" ? "This week" : "Today"}
            </Button>
          )}
        </div>
      </div>

      {q.isPending ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : period === "DAY" && day.data ? (
        <DaySummary r={day.data} />
      ) : period === "WEEK" && week.data ? (
        <WeekSummary r={week.data} />
      ) : null}

      <Card className="pb-5">
        <CardHeader
          title="Reflect"
          description={audit ? `Last saved ${timeAgo(audit.updatedAt)}` : "Write as much or as little as you like - every field is optional."}
        />
        <form
          className="space-y-4 px-5 pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field label="Where did your time go?" htmlFor="a-where">
            <Textarea id="a-where" value={form.whereItWent} maxLength={1000} onChange={set("whereItWent")} />
          </Field>
          <Field label="Which activity was meaningful?" htmlFor="a-meaningful">
            <Textarea id="a-meaningful" value={form.meaningful} maxLength={1000} onChange={set("meaningful")} />
          </Field>
          <Field label="Which was unnecessary?" htmlFor="a-unnecessary" hint="Your own judgement - rest and time with people are never a waste.">
            <Textarea id="a-unnecessary" value={form.unnecessary} maxLength={1000} onChange={set("unnecessary")} />
          </Field>
          <Field label={`What should change ${next}?`} htmlFor="a-change" hint="One small, concrete change is plenty.">
            <Textarea id="a-change" value={form.changeNext} maxLength={1000} onChange={set("changeNext")} />
          </Field>
          <Button type="submit" variant="accent" loading={save.isPending}>
            Save audit
          </Button>
        </form>
      </Card>
    </div>
  );
}

function DaySummary({ r }: { r: DayReport }) {
  const top = r.byCategory.filter((c) => c.minutes > 0).slice(0, 6);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Tracked" value={minutes(r.trackedMinutes)} hint={`not tracked ${minutes(r.untrackedMinutes)}`} />
        <StatTile label="Focus sessions" value={minutes(r.focusMinutes)} />
        <StatTile label="Rated meaningful" value={minutes(r.byValue.MEANINGFUL ?? 0)} hint="by you" />
        <StatTile label="Interruptions" value={minutes(r.interruptionMinutes)} hint="minutes lost, your estimate" />
      </div>
      {top.length > 0 ? (
        <Card className="p-5">
          <p className="mb-3 text-sm font-semibold">Top categories</p>
          <ul className="space-y-2 text-sm">
            {top.map((c) => (
              <li key={c.categoryId} className="flex items-center gap-2">
                <span aria-hidden className="size-2.5 rounded-full" style={{ background: c.color }} />
                <span className="flex-1">{c.label}</span>
                <span className="text-muted tabular">{minutes(c.minutes)}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Note>
          Nothing tracked for this day - you can still reflect from memory, or{" "}
          <Link to="/time" className="text-accent-strong underline">
            add past activities
          </Link>
          .
        </Note>
      )}
    </div>
  );
}

function WeekSummary({ r }: { r: WeekReport }) {
  const kinds = Object.entries(r.byKind)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  const meaningful = r.days.reduce((a, d) => a + (d.byValue.MEANINGFUL ?? 0), 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Tracked" value={minutes(r.trackedMinutes)} />
        <StatTile label="Focus sessions" value={minutes(r.focusMinutes)} />
        <StatTile label="Rated meaningful" value={minutes(meaningful)} hint="by you" />
        <StatTile label="Days with entries" value={`${r.days.filter((d) => d.trackedMinutes > 0).length} / 7`} />
      </div>
      {kinds.length > 0 ? (
        <Card className="p-5">
          <p className="mb-3 text-sm font-semibold">By kind</p>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {kinds.map(([k, v]) => (
              <li key={k} className="flex items-center justify-between gap-2">
                <span>{KIND_LABELS[k] ?? k}</span>
                <span className="text-muted tabular">{minutes(v)}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Note>Nothing tracked this week - reflecting from memory works too.</Note>
      )}
    </div>
  );
}
