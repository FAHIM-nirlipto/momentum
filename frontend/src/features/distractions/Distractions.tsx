import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarClock, Copy, KeyRound, ListX, Pencil, Plus, Puzzle, ShieldAlert, ShieldBan, Trash2, Zap } from "lucide-react";
import { ApiError, errorMessage, http } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import { WEEKDAYS, clock, daysFromMask, minuteToTime, minutes, shortDate, timeAgo, timeToMinute } from "@/lib/format";
import type { DistractionCategory, DistractionItem, DistractionStats, ExtensionToken, FocusSchedule } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import {
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  PageHeader,
  Pill,
  Segmented,
  Select,
  Skeleton,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/misc";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note, StatTile, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";

// ------------------------------------------------------------------ local types

interface AccessOverride {
  id: string;
  pattern: string;
  reason: string;
  minutes: number;
  createdAt: string;
  expiresAt: string;
}

interface CreatedToken {
  id: string;
  token: string;
  label: string;
}

interface DistractionResult {
  id: string;
  message: string;
}

type ItemKind = DistractionItem["kind"];
type ItemRule = DistractionItem["rule"];

const KEYS = {
  stats: (d: string) => ["focus", "distractions", "stats", d],
  items: ["focus", "distractions", "items"],
  schedules: ["focus", "distractions", "schedules"],
  overrides: ["focus", "distractions", "overrides"],
  tokens: ["focus", "distractions", "tokens"],
  categories: ["focus", "distraction-categories"],
};

const RULES: { value: ItemRule; label: string; hint: string }[] = [
  { value: "FOCUS_BLOCK", label: "Block during focus sessions", hint: "Only while a focus session is running." },
  { value: "SCHEDULE", label: "Block during focus schedules", hint: "During the time windows on the Schedules tab." },
  { value: "ALWAYS", label: "Always block", hint: "Blocked at any time (overrides stay possible)." },
  { value: "LIMIT", label: "Daily time limit", hint: "Allowed until today's limit is reached." },
  { value: "WARN", label: "Gentle reminder only", hint: "Shows a pause-and-think page, never blocks." },
];
const RULE_LABEL = Object.fromEntries(RULES.map((r) => [r.value, r.label])) as Record<ItemRule, string>;

const KIND_OPTIONS: { value: ItemKind; label: string }[] = [
  { value: "WEBSITE", label: "Website" },
  { value: "APP", label: "App" },
  { value: "ACTIVITY", label: "Activity" },
];

const SERVER_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") || "http://localhost:8096";

function fieldsOf(e: unknown): Record<string, string> {
  return e instanceof ApiError ? e.fields : {};
}

function enforcementText(kind: ItemKind) {
  return kind === "WEBSITE" ? "Blocked by the browser extension when installed" : "Awareness only - the web app cannot block other apps";
}

// ------------------------------------------------------------------ screen

export default function Distractions() {
  const [tab, setTab] = useState("patterns");
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Attention"
        title="Distractions"
        description="Notice what pulls you away, decide what to limit, and keep emergency access honest."
      />
      <Tabs value={tab} onValueChange={setTab}>
        <div className="-mx-4 overflow-x-auto px-4 pb-1">
          <TabsList className="w-max">
            <TabsTrigger value="patterns">Patterns</TabsTrigger>
            <TabsTrigger value="list">My list</TabsTrigger>
            <TabsTrigger value="schedules">Schedules</TabsTrigger>
            <TabsTrigger value="overrides">Overrides</TabsTrigger>
            <TabsTrigger value="extension">Extension</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="patterns" className="mt-6">
          <Patterns />
        </TabsContent>
        <TabsContent value="list" className="mt-6">
          <MyList />
        </TabsContent>
        <TabsContent value="schedules" className="mt-6">
          <Schedules />
        </TabsContent>
        <TabsContent value="overrides" className="mt-6">
          <Overrides />
        </TabsContent>
        <TabsContent value="extension" className="mt-6">
          <Extension />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ------------------------------------------------------------------ patterns

type Range = "7" | "30" | "90";

function Patterns() {
  const qc = useQueryClient();
  const [range, setRange] = useState<Range>("30");
  const [logOpen, setLogOpen] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [allRecent, setAllRecent] = useState(false);
  const cats = useQuery({ queryKey: KEYS.categories, queryFn: () => http.get<DistractionCategory[]>("/distractions/categories"), staleTime: Infinity });
  const q = useQuery({ queryKey: KEYS.stats(range), queryFn: () => http.get<DistractionStats>("/distractions/stats", { days: range }) });

  const del = useAction<string, void>((id) => http.del<void>(`/distractions/${id}`), {
    invalidate: [["focus"], ["dashboard"], ["time"]],
    success: "Removed",
    onSuccess: () => setDeleting(null),
  });

  const s = q.data;
  const hours = useMemo(() => {
    if (!s || s.byHour.length === 0) return [];
    const hs = s.byHour.map((h) => h.hour);
    const lo = Math.min(...hs);
    const hi = Math.max(...hs);
    return Array.from({ length: hi - lo + 1 }, (_, i) => ({
      label: `${String(lo + i).padStart(2, "0")}h`,
      count: s.byHour.find((h) => h.hour === lo + i)?.count ?? 0,
    }));
  }, [s]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Range>
          label="Period"
          value={range}
          onChange={setRange}
          options={[
            { value: "7", label: "7 days" },
            { value: "30", label: "30 days" },
            { value: "90", label: "90 days" },
          ]}
        />
        <Button variant="outline" onClick={() => setLogOpen(true)}>
          <Zap /> Log a distraction
        </Button>
      </div>

      {q.isPending ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : s && s.total === 0 && s.recent.length === 0 && s.siteUsage.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ShieldBan />}
            title="Nothing noted yet"
            description="During a focus session, tap “I got distracted”. Or log one here whenever you notice it - patterns show up after a few."
            action={
              <Button variant="accent" onClick={() => setLogOpen(true)}>
                Log a distraction
              </Button>
            }
          />
        </Card>
      ) : s ? (
        <>
          <BiggestPull s={s} categories={cats.data ?? []} />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile label="Noted" value={s.total} hint={`${shortDate(s.from)} – ${shortDate(s.to)}`} />
            <StatTile label="Inside vs outside" value={`${s.internal} · ${s.external}`} hint="internal · external triggers" />
            <StatTile label="Acted on" value={s.total ? `${Math.round((s.actedOn / s.total) * 100)}%` : "–"} hint={`${s.actedOn} of ${s.total}`} />
            <StatTile label="Minutes lost" value={minutes(s.minutesLost)} hint={`${s.duringFocus} during focus sessions`} />
          </div>
          <Note>All numbers come from what you logged yourself (and the extension's blocked page, if you use it). Estimates, not measurements.</Note>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="pb-4">
              <CardHeader title="By category" />
              {s.byCategory.length === 0 ? (
                <p className="px-5 pt-3 text-sm text-muted">No events in this period.</p>
              ) : (
                <div className="mt-3 px-2" style={{ height: Math.max(120, s.byCategory.length * 36) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={s.byCategory} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
                      <XAxis type="number" {...chartAxis} allowDecimals={false} />
                      <YAxis type="category" dataKey="label" {...chartAxis} width={120} />
                      <Tooltip
                        {...chartTooltip}
                        formatter={(v, name) => [v as number, name === "count" ? "Times" : "Acted on"]}
                      />
                      <Bar dataKey="count" fill={chart(0)} radius={[0, 6, 6, 0]} maxBarSize={18} />
                      <Bar dataKey="actedOn" fill={chart(1)} radius={[0, 6, 6, 0]} maxBarSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
              <p className="mt-2 flex gap-4 px-5 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full" style={{ background: chart(0) }} /> Times
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full" style={{ background: chart(1) }} /> Acted on
                </span>
              </p>
            </Card>

            <Card className="pb-4">
              <CardHeader title="Internal vs external" description="Urges and thoughts vs pings and people" />
              {s.total === 0 ? (
                <p className="px-5 pt-3 text-sm text-muted">No events in this period.</p>
              ) : (
                <div className="flex items-center gap-4 px-5 pt-2">
                  <div className="h-40 w-40 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[
                            { name: "Internal", value: s.internal },
                            { name: "External", value: s.external },
                          ]}
                          dataKey="value"
                          innerRadius={42}
                          outerRadius={66}
                          paddingAngle={2}
                          stroke="none"
                        >
                          <Cell fill={chart(0)} />
                          <Cell fill={chart(2)} />
                        </Pie>
                        <Tooltip {...chartTooltip} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="space-y-2 text-sm">
                    <li className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ background: chart(0) }} /> Internal: {s.internal}
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ background: chart(2) }} /> External: {s.external}
                    </li>
                  </ul>
                </div>
              )}
            </Card>
          </div>

          {hours.length > 0 && (
            <Card className="pb-4">
              <CardHeader title="By hour of day" description="When distractions tend to show up" />
              <div className="mt-4 h-44 px-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hours} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                    <XAxis dataKey="label" {...chartAxis} minTickGap={6} />
                    <YAxis {...chartAxis} allowDecimals={false} />
                    <Tooltip {...chartTooltip} formatter={(v) => [v as number, "Times"]} />
                    <Bar dataKey="count" fill={chart(3)} radius={[6, 6, 0, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {s.siteUsage.length > 0 && (
            <Card className="pb-2">
              <CardHeader title="Site usage" description="Opt-in minutes reported by the extension for sites on your list only" />
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th className="px-5 py-2 font-medium">Site</th>
                      <th className="px-3 py-2 text-right font-medium">Time</th>
                      <th className="px-5 py-2 text-right font-medium">Blocked visits</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {s.siteUsage.map((u) => (
                      <tr key={u.pattern}>
                        <td className="px-5 py-2.5 font-medium">{u.pattern}</td>
                        <td className="px-3 py-2.5 text-right tabular">{minutes(u.minutes)}</td>
                        <td className="px-5 py-2.5 text-right tabular">{u.blockedAttempts}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card className="pb-2">
            <CardHeader title="Recent" description="Your latest notes (any period)" />
            {s.recent.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted">Nothing yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {(allRecent ? s.recent : s.recent.slice(0, 5)).map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-2 px-5 py-3 text-sm">
                    <span className="font-medium">{d.label}</span>
                    <Pill className="bg-surface-2 text-muted">{d.triggerSource === "INTERNAL" ? "Internal" : "External"}</Pill>
                    {d.actedOn && <Pill className="bg-warning-soft text-warning">Acted on</Pill>}
                    {d.sessionId && (
                      <Link to={`/focus/sessions/${d.sessionId}`} className="text-xs text-accent-strong hover:underline">
                        in a session
                      </Link>
                    )}
                    {d.source === "EXTENSION" && <Pill className="bg-info-soft text-info">Extension</Pill>}
                    <span className="ml-auto text-xs text-muted">
                      {d.minutesLost ? `${d.minutesLost} min · ` : ""}
                      {timeAgo(d.occurredAt)}
                    </span>
                    <Button variant="ghost" size="icon-sm" aria-label={`Delete ${d.label} entry`} onClick={() => setDeleting(d.id)}>
                      <Trash2 />
                    </Button>
                    {d.note && <p className="w-full text-[13px] text-muted">{d.note}</p>}
                  </li>
                ))}
              </ul>
            )}
            {!allRecent && s.recent.length > 5 && (
              <button type="button" onClick={() => setAllRecent(true)} className="w-full cursor-pointer px-5 py-3 text-left text-sm font-semibold text-accent-strong hover:underline">
                Show all {s.recent.length}
              </button>
            )}
          </Card>
        </>
      ) : null}

      <LogDialog
        open={logOpen}
        onOpenChange={setLogOpen}
        onLogged={() => {
          void qc.invalidateQueries({ queryKey: ["focus"] });
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this entry?"
        description="It will be removed from your patterns."
        confirmLabel="Delete"
        loading={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </div>
  );
}

const MINUTE_CHIPS = [0, 2, 5, 10, 15];

function LogDialog({ open, onOpenChange, onLogged }: { open: boolean; onOpenChange: (o: boolean) => void; onLogged: () => void }) {
  const cats = useQuery({ queryKey: KEYS.categories, queryFn: () => http.get<DistractionCategory[]>("/distractions/categories"), staleTime: Infinity });
  const [cat, setCat] = useState<DistractionCategory | null>(null);
  const [trigger, setTrigger] = useState<"INTERNAL" | "EXTERNAL">("INTERNAL");
  const [actedOn, setActedOn] = useState(false);
  const [lost, setLost] = useState(0);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) {
      setCat(null);
      setActedOn(false);
      setLost(0);
      setNote("");
    }
  }, [open]);

  const log = useAction<void, DistractionResult>(
    () =>
      http.post<DistractionResult>("/distractions", {
        category: cat!.code,
        triggerSource: trigger,
        actedOn,
        minutesLost: lost,
        note: note.trim() || null,
      }),
    {
      success: (d) => d.message,
      onSuccess: () => {
        onOpenChange(false);
        onLogged();
      },
    },
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>What pulled you away?</DialogTitle>
          <DialogDescription>Noticing is the skill. No judgement here.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 overflow-y-auto px-5 pb-5">
          {cats.isPending ? (
            <Skeleton className="h-40" />
          ) : cats.isError ? (
            <ErrorState onRetry={() => void cats.refetch()} />
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {(cats.data ?? []).map((c) => (
                <button
                  key={c.code}
                  type="button"
                  aria-pressed={cat?.code === c.code}
                  onClick={() => {
                    setCat(c);
                    setTrigger(c.source);
                  }}
                  className={cn(
                    "min-h-11 cursor-pointer rounded-2xl border px-3 py-2 text-left text-sm font-medium transition-colors",
                    cat?.code === c.code ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2",
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Where did it come from?</p>
            <Segmented
              size="sm"
              label="Trigger source"
              value={trigger}
              onChange={setTrigger}
              options={[
                { value: "INTERNAL", label: "Inside (thought, urge)" },
                { value: "EXTERNAL", label: "Outside (ping, person)" },
              ]}
            />
          </div>
          <label className="flex items-center justify-between gap-3 text-sm font-medium">
            Did you act on it?
            <Switch checked={actedOn} onCheckedChange={setActedOn} aria-label="Did you act on it?" />
          </label>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Minutes lost</p>
            <Segmented
              size="sm"
              label="Minutes lost"
              value={String(lost)}
              onChange={(v) => setLost(Number(v))}
              options={MINUTE_CHIPS.map((m) => ({ value: String(m), label: m === 0 ? "None" : `${m}` }))}
            />
          </div>
          <Field label="Note (optional)" htmlFor="log-note">
            <Input id="log-note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Button variant="accent" className="w-full" disabled={!cat} loading={log.isPending} onClick={() => log.mutate()}>
            Log it
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ my list

interface ItemForm {
  kind: ItemKind;
  pattern: string;
  label: string;
  rule: ItemRule;
  dailyLimitMinutes: string;
  allowInBreaks: boolean;
  enabled: boolean;
}

const EMPTY_ITEM: ItemForm = { kind: "WEBSITE", pattern: "", label: "", rule: "FOCUS_BLOCK", dailyLimitMinutes: "30", allowInBreaks: true, enabled: true };

function itemBody(f: ItemForm) {
  return {
    kind: f.kind,
    pattern: f.pattern.trim(),
    label: f.label.trim() || null,
    rule: f.rule,
    dailyLimitMinutes: f.rule === "LIMIT" ? Number(f.dailyLimitMinutes) || null : null,
    allowInBreaks: f.allowInBreaks,
    enabled: f.enabled,
  };
}

function MyList() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEYS.items, queryFn: () => http.get<DistractionItem[]>("/distractions/items") });
  const [editing, setEditing] = useState<DistractionItem | "new" | null>(null);
  const [deleting, setDeleting] = useState<DistractionItem | null>(null);

  const setList = (list: DistractionItem[]) => qc.setQueryData(KEYS.items, list);
  const toggle = useAction<DistractionItem, DistractionItem[]>(
    (it) =>
      http.put<DistractionItem[]>(`/distractions/items/${it.id}`, {
        ...itemBody({ ...it, label: it.label ?? "", dailyLimitMinutes: String(it.dailyLimitMinutes ?? "") }),
        enabled: !it.enabled,
      }),
    { onSuccess: setList },
  );
  const del = useAction<string, DistractionItem[]>((id) => http.del<DistractionItem[]>(`/distractions/items/${id}`), {
    success: "Removed from your list",
    onSuccess: (list) => {
      setList(list);
      setDeleting(null);
    },
  });

  const items = q.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Note className="max-w-xl text-sm">
          Websites on this list are blocked by the browser extension when it's installed. Apps and activities are awareness only - the web app cannot
          block other apps, but listing them helps you notice the pattern.
        </Note>
        <Button variant="accent" onClick={() => setEditing("new")}>
          <Plus /> Add
        </Button>
      </div>
      {q.isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ListX />}
            title="Your list is empty"
            description="Add the sites, apps or habits that most often pull you away - e.g. youtube.com during focus sessions."
            action={
              <Button variant="accent" onClick={() => setEditing("new")}>
                Add the first one
              </Button>
            }
          />
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {items.map((it) => (
              <li key={it.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("font-medium", !it.enabled && "text-muted")}>{it.label || it.pattern}</span>
                    <Pill className="bg-surface-2 text-muted">{it.kind.toLowerCase()}</Pill>
                  </div>
                  {it.label && <p className="text-xs text-muted">{it.pattern}</p>}
                  <p className="mt-0.5 text-[13px]">
                    {RULE_LABEL[it.rule]}
                    {it.rule === "LIMIT" && it.dailyLimitMinutes ? ` · ${minutes(it.dailyLimitMinutes)} a day` : ""}
                    {it.allowInBreaks ? " · allowed in breaks" : ""}
                  </p>
                  <p className={cn("mt-0.5 text-xs", it.enforcement === "EXTENSION" ? "text-info" : "text-muted")}>{enforcementText(it.kind)}</p>
                </div>
                <div className="flex items-center gap-1">
                  <Switch
                    checked={it.enabled}
                    onCheckedChange={() => toggle.mutate(it)}
                    disabled={toggle.isPending}
                    aria-label={`${it.enabled ? "Disable" : "Enable"} ${it.label || it.pattern}`}
                  />
                  <Button variant="ghost" size="icon-sm" aria-label={`Edit ${it.label || it.pattern}`} onClick={() => setEditing(it)}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Delete ${it.label || it.pattern}`} onClick={() => setDeleting(it)}>
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <ItemDialog editing={editing} onClose={() => setEditing(null)} onSaved={setList} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Remove from your list?"
        description={deleting ? `${deleting.label || deleting.pattern} will no longer be limited.` : undefined}
        confirmLabel="Remove"
        loading={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </div>
  );
}

function ItemDialog({
  editing,
  onClose,
  onSaved,
}: {
  editing: DistractionItem | "new" | null;
  onClose: () => void;
  onSaved: (list: DistractionItem[]) => void;
}) {
  const [f, setF] = useState<ItemForm>(EMPTY_ITEM);
  const [errs, setErrs] = useState<Record<string, string>>({});
  useEffect(() => {
    setErrs({});
    if (editing === "new") setF(EMPTY_ITEM);
    else if (editing)
      setF({
        kind: editing.kind,
        pattern: editing.pattern,
        label: editing.label ?? "",
        rule: editing.rule,
        dailyLimitMinutes: String(editing.dailyLimitMinutes ?? 30),
        allowInBreaks: editing.allowInBreaks,
        enabled: editing.enabled,
      });
  }, [editing]);

  const save = useMutation({
    mutationFn: () =>
      editing && editing !== "new"
        ? http.put<DistractionItem[]>(`/distractions/items/${editing.id}`, itemBody(f))
        : http.post<DistractionItem[]>("/distractions/items", itemBody(f)),
    onSuccess: (list) => {
      onSaved(list);
      toast.success("Saved");
      onClose();
    },
    onError: (e) => {
      const fe = fieldsOf(e);
      setErrs(fe);
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!f.pattern.trim()) local.pattern = f.kind === "WEBSITE" ? "Enter a domain such as youtube.com" : "Give it a name";
    if (f.rule === "LIMIT" && !(Number(f.dailyLimitMinutes) >= 1 && Number(f.dailyLimitMinutes) <= 1440))
      local.dailyLimitMinutes = "Choose 1 to 1440 minutes";
    setErrs(local);
    if (!Object.keys(local).length) save.mutate();
  };

  return (
    <Dialog open={!!editing} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{editing === "new" ? "Add to your list" : "Edit"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4 overflow-y-auto px-5 pb-5" noValidate>
          <Segmented<ItemKind> label="Kind" value={f.kind} onChange={(kind) => setF({ ...f, kind })} options={KIND_OPTIONS} />
          <p className="text-xs text-muted">{enforcementText(f.kind)}.</p>
          <Field label={f.kind === "WEBSITE" ? "Website domain" : f.kind === "APP" ? "App name" : "Activity"} htmlFor="item-pattern" error={errs.pattern}>
            <Input
              id="item-pattern"
              value={f.pattern}
              maxLength={200}
              aria-invalid={!!errs.pattern}
              placeholder={f.kind === "WEBSITE" ? "youtube.com" : f.kind === "APP" ? "Instagram" : "Scrolling in bed"}
              onChange={(e) => setF({ ...f, pattern: e.target.value })}
            />
          </Field>
          <Field label="Label (optional)" htmlFor="item-label" error={errs.label}>
            <Input id="item-label" value={f.label} maxLength={80} onChange={(e) => setF({ ...f, label: e.target.value })} />
          </Field>
          <Field label="Rule" htmlFor="item-rule" hint={RULES.find((r) => r.value === f.rule)?.hint} error={errs.rule}>
            <Select id="item-rule" value={f.rule} onChange={(e) => setF({ ...f, rule: e.target.value as ItemRule })}>
              {RULES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Field>
          {f.rule === "LIMIT" && (
            <Field label="Daily limit (minutes)" htmlFor="item-limit" error={errs.dailyLimitMinutes} className="max-w-48">
              <Input
                id="item-limit"
                type="number"
                min={1}
                max={1440}
                value={f.dailyLimitMinutes}
                aria-invalid={!!errs.dailyLimitMinutes}
                onChange={(e) => setF({ ...f, dailyLimitMinutes: e.target.value })}
              />
            </Field>
          )}
          <label className="flex items-center justify-between gap-3 text-sm font-medium">
            Allow during breaks
            <Switch checked={f.allowInBreaks} onCheckedChange={(v) => setF({ ...f, allowInBreaks: v })} aria-label="Allow during breaks" />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm font-medium">
            Enabled
            <Switch checked={f.enabled} onCheckedChange={(v) => setF({ ...f, enabled: v })} aria-label="Enabled" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={save.isPending}>
              Save
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ schedules

interface ScheduleForm {
  label: string;
  daysMask: number;
  start: string;
  end: string;
  strict: boolean;
  enabled: boolean;
}

const EMPTY_SCHEDULE: ScheduleForm = { label: "Morning deep work", daysMask: 31, start: "09:00", end: "12:00", strict: false, enabled: true };

function scheduleBody(f: ScheduleForm) {
  return {
    label: f.label.trim(),
    daysMask: f.daysMask,
    startMinute: timeToMinute(f.start),
    endMinute: timeToMinute(f.end),
    strict: f.strict,
    enabled: f.enabled,
  };
}

function Schedules() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEYS.schedules, queryFn: () => http.get<FocusSchedule[]>("/distractions/schedules") });
  const [editing, setEditing] = useState<FocusSchedule | "new" | null>(null);
  const [deleting, setDeleting] = useState<FocusSchedule | null>(null);
  const setList = (list: FocusSchedule[]) => qc.setQueryData(KEYS.schedules, list);

  const toggle = useAction<FocusSchedule, FocusSchedule[]>(
    (s) =>
      http.put<FocusSchedule[]>(`/distractions/schedules/${s.id}`, {
        label: s.label,
        daysMask: s.daysMask,
        startMinute: s.startMinute,
        endMinute: s.endMinute,
        strict: s.strict,
        enabled: !s.enabled,
      }),
    { onSuccess: setList },
  );
  const del = useAction<string, FocusSchedule[]>((id) => http.del<FocusSchedule[]>(`/distractions/schedules/${id}`), {
    success: "Schedule removed",
    onSuccess: (list) => {
      setList(list);
      setDeleting(null);
    },
  });
  const list = q.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Note className="max-w-xl text-sm">
          Focus schedules are time windows when sites with the “Block during focus schedules” rule are blocked by the extension. Strict schedules ask
          for a real reason before an emergency override.
        </Note>
        <Button variant="accent" onClick={() => setEditing("new")}>
          <Plus /> New schedule
        </Button>
      </div>
      {q.isPending ? (
        <Skeleton className="h-24" />
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CalendarClock />}
            title="No focus schedules"
            description="A schedule protects a regular block of time, e.g. weekdays 09:00–12:00."
            action={
              <Button variant="accent" onClick={() => setEditing("new")}>
                Create a schedule
              </Button>
            }
          />
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {list.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("font-medium", !s.enabled && "text-muted")}>{s.label}</span>
                    {s.strict && <Pill className="bg-warning-soft text-warning">Strict</Pill>}
                  </div>
                  <p className="text-[13px] text-muted">
                    {daysFromMask(s.daysMask)} · {minuteToTime(s.startMinute)}–{minuteToTime(s.endMinute)}
                    {s.endMinute < s.startMinute ? " (past midnight)" : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Switch checked={s.enabled} onCheckedChange={() => toggle.mutate(s)} disabled={toggle.isPending} aria-label={`${s.enabled ? "Disable" : "Enable"} ${s.label}`} />
                  <Button variant="ghost" size="icon-sm" aria-label={`Edit ${s.label}`} onClick={() => setEditing(s)}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Delete ${s.label}`} onClick={() => setDeleting(s)}>
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <ScheduleDialog editing={editing} onClose={() => setEditing(null)} onSaved={setList} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this schedule?"
        description={deleting?.label}
        confirmLabel="Delete"
        loading={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </div>
  );
}

function ScheduleDialog({
  editing,
  onClose,
  onSaved,
}: {
  editing: FocusSchedule | "new" | null;
  onClose: () => void;
  onSaved: (list: FocusSchedule[]) => void;
}) {
  const [f, setF] = useState<ScheduleForm>(EMPTY_SCHEDULE);
  const [errs, setErrs] = useState<Record<string, string>>({});
  useEffect(() => {
    setErrs({});
    if (editing === "new") setF(EMPTY_SCHEDULE);
    else if (editing)
      setF({
        label: editing.label,
        daysMask: editing.daysMask,
        start: minuteToTime(editing.startMinute),
        end: minuteToTime(editing.endMinute),
        strict: editing.strict,
        enabled: editing.enabled,
      });
  }, [editing]);

  const save = useMutation({
    mutationFn: () =>
      editing && editing !== "new"
        ? http.put<FocusSchedule[]>(`/distractions/schedules/${editing.id}`, scheduleBody(f))
        : http.post<FocusSchedule[]>("/distractions/schedules", scheduleBody(f)),
    onSuccess: (list) => {
      onSaved(list);
      toast.success("Schedule saved");
      onClose();
    },
    onError: (e) => {
      const fe = fieldsOf(e);
      setErrs(fe);
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!f.label.trim()) local.label = "Give it a name";
    if (f.daysMask === 0) local.daysMask = "Pick at least one day";
    if (!f.start || !f.end) local.endMinute = "Choose a start and end time";
    else if (f.start === f.end) local.endMinute = "End must differ from the start";
    setErrs(local);
    if (!Object.keys(local).length) save.mutate();
  };

  return (
    <Dialog open={!!editing} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{editing === "new" ? "New focus schedule" : "Edit schedule"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4 overflow-y-auto px-5 pb-5" noValidate>
          <Field label="Name" htmlFor="sch-label" error={errs.label}>
            <Input id="sch-label" value={f.label} maxLength={80} aria-invalid={!!errs.label} onChange={(e) => setF({ ...f, label: e.target.value })} />
          </Field>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Days</p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Days">
              {WEEKDAYS.map((d, i) => {
                const on = (f.daysMask & (1 << i)) !== 0;
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setF({ ...f, daysMask: f.daysMask ^ (1 << i) })}
                    className={cn(
                      "h-10 min-w-11 cursor-pointer rounded-full border px-2 text-sm font-medium transition-colors",
                      on ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2",
                    )}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
            {errs.daysMask && (
              <p role="alert" className="text-[13px] text-danger">
                {errs.daysMask}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start" htmlFor="sch-start" error={errs.startMinute}>
              <Input id="sch-start" type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
            </Field>
            <Field label="End" htmlFor="sch-end" error={errs.endMinute}>
              <Input id="sch-end" type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
            </Field>
          </div>
          <label className="flex items-center justify-between gap-3 text-sm font-medium">
            <span>
              Strict mode
              <span className="block text-xs font-normal text-muted">Overrides need a real reason (10+ characters).</span>
            </span>
            <Switch checked={f.strict} onCheckedChange={(v) => setF({ ...f, strict: v })} aria-label="Strict mode" />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm font-medium">
            Enabled
            <Switch checked={f.enabled} onCheckedChange={(v) => setF({ ...f, enabled: v })} aria-label="Enabled" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={save.isPending}>
              Save
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ overrides

function Overrides() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEYS.overrides, queryFn: () => http.get<AccessOverride[]>("/distractions/overrides") });
  const [pattern, setPattern] = useState("");
  const [reason, setReason] = useState("");
  const [mins, setMins] = useState("10");
  const [errs, setErrs] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: () => http.post<{ pattern: string; expiresAt: string }>("/distractions/overrides", { pattern: pattern.trim(), reason: reason.trim(), minutes: Number(mins) }),
    onSuccess: (d) => {
      toast.success(`${d.pattern} allowed until ${clock(d.expiresAt)}`);
      setPattern("");
      setReason("");
      setErrs({});
      void qc.invalidateQueries({ queryKey: KEYS.overrides });
    },
    onError: (e) => {
      const fe = fieldsOf(e);
      setErrs(fe);
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!pattern.trim()) local.pattern = "Which site or item?";
    if (reason.trim().length < 3) local.reason = "Write a short reason (at least 3 characters).";
    const m = Number(mins);
    if (!(m >= 1 && m <= 120)) local.minutes = "1 to 120 minutes";
    setErrs(local);
    if (!Object.keys(local).length) save.mutate();
  };

  const list = q.data ?? [];
  const now = Date.now();

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.2fr]">
      <Card className="pb-5">
        <CardHeader title="Emergency override" description="Temporary access with a reason. Every override is kept here so nothing is silently bypassed." />
        <form onSubmit={submit} className="space-y-4 px-5 pt-4" noValidate>
          <Field label="Site or item" htmlFor="ov-pattern" error={errs.pattern}>
            <Input id="ov-pattern" value={pattern} maxLength={200} placeholder="youtube.com" aria-invalid={!!errs.pattern} onChange={(e) => setPattern(e.target.value)} />
          </Field>
          <Field
            label="Reason"
            htmlFor="ov-reason"
            error={errs.reason}
            hint="If a strict schedule is active right now, write a real reason (10+ characters)."
          >
            <Input id="ov-reason" value={reason} maxLength={300} aria-invalid={!!errs.reason} onChange={(e) => setReason(e.target.value)} placeholder="Need the tutorial video for this task" />
          </Field>
          <Field label="Minutes" htmlFor="ov-min" error={errs.minutes} className="max-w-40">
            <Input id="ov-min" type="number" min={1} max={120} value={mins} onChange={(e) => setMins(e.target.value)} />
          </Field>
          <Button type="submit" variant="accent" loading={save.isPending}>
            <ShieldAlert /> Allow temporarily
          </Button>
        </form>
      </Card>

      <Card className="pb-2">
        <CardHeader title="Override history" description="Last 30 days" />
        {q.isPending ? (
          <div className="p-5">
            <Skeleton className="h-16" />
          </div>
        ) : q.isError ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        ) : list.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">No overrides in the last 30 days.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {list.map((o) => {
              const active = new Date(o.expiresAt).getTime() > now;
              return (
                <li key={o.id} className="px-5 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{o.pattern}</span>
                    <span className="text-muted">· {o.minutes} min</span>
                    {active && <Pill className="bg-warning-soft text-warning">Active until {clock(o.expiresAt)}</Pill>}
                    <span className="ml-auto text-xs text-muted">{timeAgo(o.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 text-[13px] text-muted">“{o.reason}”</p>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ browser extension

function Extension() {
  const q = useQuery({ queryKey: KEYS.tokens, queryFn: () => http.get<ExtensionToken[]>("/extension/tokens") });
  const [label, setLabel] = useState("Chrome on my laptop");
  const [created, setCreated] = useState<CreatedToken | null>(null);
  const [revoking, setRevoking] = useState<ExtensionToken | null>(null);
  const [labelErr, setLabelErr] = useState<string | undefined>();

  const create = useAction<void, CreatedToken>(() => http.post<CreatedToken>("/extension/tokens", { label: label.trim() }), {
    invalidate: [KEYS.tokens],
    onSuccess: (t) => setCreated(t),
  });
  const revoke = useAction<string, void>((id) => http.del<void>(`/extension/tokens/${id}`), {
    invalidate: [KEYS.tokens],
    success: "Token revoked - the extension using it is now disconnected",
    onSuccess: () => setRevoking(null),
  });

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied`);
    } catch {
      toast.error("Couldn't copy - select the text and copy it manually.");
    }
  };

  const tokens = q.data ?? [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="pb-5">
          <CardHeader title="Connect the browser extension" description="Blocks the websites on your list during focus sessions and schedules." />
          <ol className="mt-4 list-decimal space-y-2 pl-10 pr-5 text-sm">
            <li>Create a token below (it is shown only once).</li>
            <li>
              Open <code className="rounded bg-surface-2 px-1.5 py-0.5 text-[13px]">chrome://extensions</code>, switch on <b>Developer mode</b>, click{" "}
              <b>Load unpacked</b> and pick the <code className="rounded bg-surface-2 px-1.5 py-0.5 text-[13px]">extension/</code> folder from the
              MOMENTUM repository.
            </li>
            <li>
              In the extension's options paste the server URL{" "}
              <button type="button" onClick={() => void copy(SERVER_URL, "Server URL")} className="cursor-pointer font-mono text-[13px] text-accent-strong underline">
                {SERVER_URL}
              </button>{" "}
              and your token.
            </li>
          </ol>
        </Card>
        <Card className="pb-5">
          <CardHeader title="What the extension collects" />
          <ul className="mt-3 space-y-2 px-5 text-sm">
            <li>• It downloads only your own list, schedules and focus status.</li>
            <li>
              • Usage minutes - only for sites on your list, and only if you opt in (extension usage tracking in{" "}
              <Link to="/settings" className="text-accent-strong underline">
                Settings
              </Link>
              ).
            </li>
            <li>• No browsing history. Sites that aren't on your list are never reported.</li>
            <li>• Revoke a token any time to disconnect it instantly.</li>
          </ul>
          <Note className="mt-3 px-5">Apps and activities can't be blocked from a web app - they stay awareness-only.</Note>
        </Card>
      </div>

      <Card className="pb-5">
        <CardHeader title="Extension tokens" description="Up to 5 active tokens" />
        <form
          className="flex flex-wrap items-end gap-3 px-5 pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!label.trim()) {
              setLabelErr("Give the token a name");
              return;
            }
            setLabelErr(undefined);
            create.mutate();
          }}
        >
          <Field label="Token name" htmlFor="tok-label" error={labelErr} className="min-w-0 flex-1 basis-56">
            <Input id="tok-label" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <Button type="submit" variant="accent" loading={create.isPending}>
            <KeyRound /> Create token
          </Button>
        </form>

        {created && (
          <div className="mx-5 mt-4 space-y-2 rounded-2xl border border-spark bg-spark-soft p-4">
            <p className="text-sm font-semibold">Copy this token now - it won't be shown again.</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 break-all rounded-xl bg-surface px-3 py-2 font-mono text-[13px]">{created.token}</code>
              <Button variant="outline" size="sm" onClick={() => void copy(created.token, "Token")}>
                <Copy /> Copy
              </Button>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setCreated(null)}>
              I've saved it
            </Button>
          </div>
        )}

        {q.isPending ? (
          <div className="p-5">
            <Skeleton className="h-12" />
          </div>
        ) : q.isError ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        ) : tokens.length === 0 ? (
          <div className="flex items-center gap-2 px-5 pt-4 text-sm text-muted">
            <Puzzle className="size-4" aria-hidden /> No extension connected yet.
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {tokens.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{t.label}</p>
                  <p className="text-xs text-muted">
                    Created {shortDate(t.createdAt)} · {t.lastUsedAt ? `last used ${timeAgo(t.lastUsedAt)}` : "not used yet"}
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setRevoking(t)}>
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(o) => !o && setRevoking(null)}
        title="Revoke this token?"
        description={revoking ? `“${revoking.label}” will stop working immediately.` : undefined}
        confirmLabel="Revoke"
        loading={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking.id)}
      />
    </div>
  );
}

/**
 * Turns the numbers into one thing to try. External pulls are handled by changing the environment (Atomic Habits ch. 6,
 * "make it invisible"); internal ones by noticing and parking the thought (Powerful Focus day 5).
 */
function BiggestPull({ s, categories }: { s: DistractionStats; categories: DistractionCategory[] }) {
  const top = [...s.byCategory].sort((a, b) => b.count - a.count)[0];
  if (!top) return null;
  const peak = [...s.byHour].sort((a, b) => b.count - a.count)[0];
  const source = categories.find((c) => c.code === top.category)?.source ?? (s.external >= s.internal ? "EXTERNAL" : "INTERNAL");
  const external = source === "EXTERNAL";
  return (
    <Card className="p-5 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-strong">Your biggest pull</p>
      <p className="mt-1 font-display text-2xl leading-snug">
        {top.label} <span className="text-base font-normal text-muted">· {top.count} times{peak ? `, mostly around ${String(peak.hour).padStart(2, "0")}:00` : ""}</span>
      </p>
      <p className="mt-3 text-sm">
        <span className="font-semibold">One thing to try: </span>
        {external
          ? "change the setup, not your willpower - put the phone in another room, turn the notification off, or add the site to your list so it's blocked during focus."
          : "when the urge comes, press N, write it down, and go back. Wait ten minutes before acting on it - most urges fade on their own."}
      </p>
      {external && (
        <p className="mt-1 text-xs text-muted">Use the “My list” tab to block a site during focus (needs the browser extension).</p>
      )}
    </Card>
  );
}