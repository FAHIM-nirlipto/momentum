import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, Bot, Search, ShieldCheck, UserCog, Users } from "lucide-react";
import { http, ApiError, errorMessage } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import { useAuth } from "@/stores/auth";
import { label, shortDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import {
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  PageHeader,
  Pill,
  Select,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note, StatTile, chart, chartAxis, chartTooltip } from "@/components/layout/Shared";

// ---------------------------------------------------------------- local types (mirror AdminController / SystemController)

interface AdminDashboard {
  users: number;
  newUsers7d: number;
  weeklyActiveUsers: number;
  onboardingCompletion: number | null;
  firstMeaningfulAction: number | null;
  focusSessions7d: number;
  focusCompletionRate: number | null;
  habitLogs7d: number;
  milestonesDone30d: number;
  learningSessions7d: number;
  weeklyReviews30d: number;
  /** Optional: an older backend build doesn't send it - the tile just hides. */
  userReportedImprovement?: { raters30d: number; average: number | null; feelingBetterPct: number | null; minRaters: number };
  plans: { plan: string; users: number }[];
  signups: { date: string; count: number }[];
  tracks: number;
  note: string;
}

type AccountStatus = "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
type PlanCode = "FREE" | "PREMIUM" | "PRO" | "TEAM";

interface AdminUser {
  id: string;
  username: string;
  email: string;
  status: AccountStatus | string;
  onboarded: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  plan: PlanCode | string;
  roles: string | null;
}

interface AuditRow {
  id: string;
  kind: string;
  targetType: string | null;
  targetId: string | null;
  details: string | null;
  createdAt: string;
  actor: string | null;
}

interface SystemStatus {
  name: string;
  ai: { configured: boolean; provider: string };
  webPush: boolean;
  tracks: number;
}

const PLANS: PlanCode[] = ["FREE", "PREMIUM", "PRO", "TEAM"];
const STATUSES: AccountStatus[] = ["ACTIVE", "SUSPENDED", "DEACTIVATED"];

const pct = (v: number | null) => (v === null || v === undefined ? "—" : `${v}%`);

function fieldError(err: unknown, f: string): string | undefined {
  return err instanceof ApiError ? err.fields[f] : undefined;
}

export default function Admin() {
  const [tab, setTab] = useState("overview");
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin"
        title="Administration"
        description="Aggregate product health, account management and the audit trail."
        actions={
          <Pill className="bg-accent-soft text-accent-strong">
            <ShieldCheck className="size-3" /> Admins never see private content
          </Pill>
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <TabsList>
            <TabsTrigger value="overview">
              <Activity /> Overview
            </TabsTrigger>
            <TabsTrigger value="users">
              <Users /> Users
            </TabsTrigger>
            <TabsTrigger value="audit">
              <UserCog /> Audit log
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="overview" className="mt-5">
          <Overview />
        </TabsContent>
        <TabsContent value="users" className="mt-5">
          <UsersTab />
        </TabsContent>
        <TabsContent value="audit" className="mt-5">
          <AuditTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---------------------------------------------------------------- overview

function Overview() {
  const q = useQuery({ queryKey: ["admin", "dashboard"], queryFn: () => http.get<AdminDashboard>("/admin/dashboard") });
  const sys = useQuery({ queryKey: ["admin", "system"], queryFn: () => http.get<SystemStatus>("/system/status") });

  if (q.isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
    );
  }
  if (q.isError || !q.data) {
    return (
      <Card>
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      </Card>
    );
  }
  const d = q.data;
  const totalPlans = d.plans.reduce((a, p) => a + Number(p.users), 0) || 1;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Users" value={d.users} hint={`${d.newUsers7d} new in 7 days`} />
        <StatTile label="Weekly active" value={d.weeklyActiveUsers} hint="Signed in during the last 7 days" />
        <StatTile label="Onboarding completed" value={pct(d.onboardingCompletion)} />
        <StatTile label="First meaningful action" value={pct(d.firstMeaningfulAction)} hint="Share of users" />
        <StatTile label="Focus sessions (7d)" value={d.focusSessions7d} hint={`${pct(d.focusCompletionRate)} completed`} />
        <StatTile label="Habit logs (7d)" value={d.habitLogs7d} />
        <StatTile label="Learning sessions (7d)" value={d.learningSessions7d} />
        <StatTile label="Milestones done (30d)" value={d.milestonesDone30d} hint={`${d.weeklyReviews30d} weekly reviews (30d)`} />
        {d.userReportedImprovement && (
          <StatTile label="Self-rated better (30d)" value={pct(d.userReportedImprovement.feelingBetterPct)} hint={d.userReportedImprovement.average == null ? `Shown from ${d.userReportedImprovement.minRaters} raters (${d.userReportedImprovement.raters30d} so far)` : `Average ${d.userReportedImprovement.average}/5 from ${d.userReportedImprovement.raters30d} people`} />
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Sign-ups" description="Last 30 days" />
          <div className="h-56 p-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.signups.map((s) => ({ ...s, count: Number(s.count) }))} margin={{ left: -20, right: 8 }}>
                <XAxis dataKey="date" {...chartAxis} tickFormatter={(v: string) => shortDate(v)} minTickGap={20} />
                <YAxis {...chartAxis} allowDecimals={false} />
                <Tooltip {...chartTooltip} labelFormatter={(l: string) => shortDate(l)} formatter={(v: number) => [v, "Sign-ups"]} />
                <Bar dataKey="count" fill={chart(0)} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">Plans</h2>
            <ul className="mt-3 space-y-2.5">
              {d.plans.map((p, i) => (
                <li key={p.plan}>
                  <div className="flex justify-between text-sm">
                    <span>{label(p.plan)}</span>
                    <span className="tabular text-muted">{p.users}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full" style={{ width: `${(Number(p.users) / totalPlans) * 100}%`, background: chart(i) }} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              <Bot className="size-4" /> System status
            </h2>
            {sys.isLoading ? (
              <Skeleton className="mt-3 h-20" />
            ) : sys.isError || !sys.data ? (
              <ErrorState message="Couldn't load system status." onRetry={() => sys.refetch()} />
            ) : (
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">AI provider</dt>
                  <dd>
                    {sys.data.ai.configured ? (
                      <Pill className="bg-success-soft text-success">{sys.data.ai.provider}</Pill>
                    ) : (
                      <Pill className="bg-surface-2 text-muted">Off - rules coach only</Pill>
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Web push</dt>
                  <dd>
                    <Pill className={sys.data.webPush ? "bg-success-soft text-success" : "bg-surface-2 text-muted"}>
                      {sys.data.webPush ? "Configured" : "Not configured"}
                    </Pill>
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Skill tracks</dt>
                  <dd className="tabular">{sys.data.tracks}</dd>
                </div>
              </dl>
            )}
          </Card>
        </div>
      </div>
      <Note className="flex items-center gap-1.5">
        <ShieldCheck className="size-3.5" /> {d.note}
      </Note>
    </div>
  );
}

// ---------------------------------------------------------------- users

function UsersTab() {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const myId = useAuth((s) => s.user?.id);
  const q = useQuery({ queryKey: ["admin", "users", query], queryFn: () => http.get<AdminUser[]>("/admin/users", { q: query }) });
  const [statusFor, setStatusFor] = useState<AdminUser | null>(null);

  const plan = useAction((v: { id: string; plan: PlanCode }) => http.post(`/admin/users/${v.id}/plan`, { plan: v.plan }), {
    invalidate: [["admin"]],
    success: "Plan updated",
  });

  return (
    <div className="space-y-4">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(input.trim());
        }}
      >
        <label htmlFor="admin-q" className="sr-only">
          Search users
        </label>
        <Input id="admin-q" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Search by username or email" className="flex-1" />
        <Button type="submit" variant="secondary">
          <Search /> Search
        </Button>
      </form>

      {q.isLoading ? (
        <Skeleton className="h-64 rounded-3xl" />
      ) : q.isError ? (
        <Card>
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        </Card>
      ) : (q.data ?? []).length === 0 ? (
        <Card>
          <EmptyState icon={<Users />} title="No users found" description={query ? `Nothing matches "${query}".` : undefined} />
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {(q.data ?? []).map((u) => {
              const self = u.id === myId;
              return (
                <li key={u.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {u.username}
                      {self && <span className="text-muted">(you)</span>}
                      {(u.roles ?? "").split(",").includes("ADMIN") && <Pill className="bg-info-soft text-info">Admin</Pill>}
                      <Pill
                        className={cn(
                          u.status === "ACTIVE" ? "bg-success-soft text-success" : u.status === "SUSPENDED" ? "bg-warning-soft text-warning" : "bg-surface-2 text-muted",
                        )}
                      >
                        {label(u.status)}
                      </Pill>
                    </p>
                    <p className="truncate text-xs text-muted">{u.email}</p>
                    <p className="text-xs text-muted">
                      Joined {shortDate(u.createdAt)} · last sign-in {u.lastLoginAt ? timeAgo(u.lastLoginAt) : "never"} ·{" "}
                      {u.onboarded ? "onboarded" : "not onboarded"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="sr-only" htmlFor={`plan-${u.id}`}>
                      Plan for {u.username}
                    </label>
                    <Select
                      id={`plan-${u.id}`}
                      value={u.plan}
                      disabled={plan.isPending && plan.variables?.id === u.id}
                      onChange={(e) => plan.mutate({ id: u.id, plan: e.target.value as PlanCode })}
                      className="h-9 w-32 text-sm"
                    >
                      {PLANS.map((p) => (
                        <option key={p} value={p}>
                          {label(p)}
                        </option>
                      ))}
                    </Select>
                    <Button size="sm" variant="outline" disabled={self} onClick={() => setStatusFor(u)} title={self ? "You can't change your own status" : undefined}>
                      Change status
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <Note>Changing a plan takes effect immediately (billing isn't live yet). Suspending or deactivating signs the person out everywhere.</Note>
      <StatusDialog user={statusFor} onClose={() => setStatusFor(null)} />
    </div>
  );
}

function StatusDialog({ user, onClose }: { user: AdminUser | null; onClose: () => void }) {
  const [status, setStatus] = useState<AccountStatus>("ACTIVE");
  const [reason, setReason] = useState("");
  const [forId, setForId] = useState<string | null>(null);
  if (user && forId !== user.id) {
    setForId(user.id);
    setStatus((STATUSES as string[]).includes(user.status) ? (user.status as AccountStatus) : "ACTIVE");
    setReason("");
  }
  const save = useAction(() => http.post(`/admin/users/${user!.id}/status`, { status, reason: reason.trim() || null }), {
    invalidate: [["admin"]],
    success: "Account status updated",
    onSuccess: () => {
      setForId(null);
      onClose();
    },
  });
  return (
    <Dialog
      open={!!user}
      onOpenChange={(o) => {
        if (!o) {
          setForId(null);
          onClose();
        }
      }}
    >
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>Account status - {user?.username}</DialogTitle>
          <DialogDescription>Recorded in the audit log. Suspended and deactivated accounts are signed out.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4 px-5 pb-5"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field label="Status" htmlFor="st-status" error={fieldError(save.error, "status")}>
            <Select id="st-status" value={status} onChange={(e) => setStatus(e.target.value as AccountStatus)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Reason (optional)" htmlFor="st-reason" error={fieldError(save.error, "reason")}>
            <Textarea id="st-reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-20" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant={status === "ACTIVE" ? "accent" : "danger"} loading={save.isPending}>
              Save status
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- audit

function AuditTab() {
  const q = useQuery({ queryKey: ["admin", "audit"], queryFn: () => http.get<AuditRow[]>("/admin/audit") });
  if (q.isLoading) return <Skeleton className="h-64 rounded-3xl" />;
  if (q.isError) {
    return (
      <Card>
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      </Card>
    );
  }
  const rows = q.data ?? [];
  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState icon={<UserCog />} title="No audit events yet" />
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader
        title="Recent events"
        description="Latest 300 security and admin events."
        action={
          <Button size="sm" variant="ghost" onClick={() => q.refetch()} loading={q.isFetching}>
            Refresh
          </Button>
        }
      />
      <ul className="divide-y divide-border px-5 pb-3 pt-2">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-sm">
            <Pill className="bg-surface-2 text-muted">{label(r.kind)}</Pill>
            <span className="font-medium">{r.actor ?? "system"}</span>
            {r.targetType && (
              <span className="text-muted">
                → {label(r.targetType)}
                {r.details ? `: ${r.details}` : ""}
              </span>
            )}
            <span className="ml-auto text-xs text-muted">{timeAgo(r.createdAt)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
