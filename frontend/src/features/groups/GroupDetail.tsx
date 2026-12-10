import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Copy, Heart, LogOut, Plus, RefreshCw, Send, ShieldCheck, Target, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { http, ApiError, errorMessage } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import type { GroupDetail as GroupDetailData } from "@/lib/types";
import { addDays, isoDate, minutes, shortDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Avatar, Card, CardHeader, ErrorState, PageHeader, Pill, ProgressBar, Segmented, Select, Skeleton, Switch } from "@/components/ui/misc";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note } from "@/components/layout/Shared";

type Member = GroupDetailData["members"][number];
type Challenge = GroupDetailData["challenges"][number];
type PostKind = "CHECKIN" | "PROGRESS" | "ENCOURAGE" | "QUESTION";
type ChallengeMetric = "FOCUS_MINUTES" | "HABIT_DAYS" | "LEARNING_MINUTES";

const POST_KINDS: { value: PostKind; label: string }[] = [
  { value: "CHECKIN", label: "Check-in" },
  { value: "PROGRESS", label: "Progress" },
  { value: "ENCOURAGE", label: "Encouragement" },
  { value: "QUESTION", label: "Question" },
];

const POST_TONE: Record<string, string> = {
  CHECKIN: "bg-surface-2 text-muted",
  PROGRESS: "bg-success-soft text-success",
  ENCOURAGE: "bg-spark-soft text-spark",
  QUESTION: "bg-info-soft text-info",
};

const METRICS: { value: ChallengeMetric; label: string }[] = [
  { value: "FOCUS_MINUTES", label: "Focus minutes" },
  { value: "HABIT_DAYS", label: "Habit days" },
  { value: "LEARNING_MINUTES", label: "Learning minutes" },
];

function fieldError(err: unknown, f: string): string | undefined {
  return err instanceof ApiError ? err.fields[f] : undefined;
}

function metricValue(metric: string, v: number) {
  return metric === "HABIT_DAYS" ? `${v} day${v === 1 ? "" : "s"}` : minutes(v);
}

export default function GroupDetail() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["group", id], queryFn: () => http.get<GroupDetailData>(`/groups/${id}`), enabled: !!id });
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [challengeOpen, setChallengeOpen] = useState(false);

  const setData = (g: GroupDetailData) => qc.setQueryData(["group", id], g);

  const leave = useAction(() => http.del<void>(`/groups/${id}/membership`), {
    invalidate: [["groups"]],
    success: () => (q.data?.isOwner ? "Group closed" : "You left the group"),
    onSuccess: () => {
      qc.removeQueries({ queryKey: ["group", id] });
      navigate("/groups");
    },
  });

  if (q.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }
  if (q.isError || !q.data) {
    const notFound = q.error instanceof ApiError && (q.error.status === 404 || q.error.status === 403);
    return (
      <Card>
        <ErrorState message={notFound ? "This group isn't available - it may have been closed, or you're no longer a member." : errorMessage(q.error)} onRetry={notFound ? undefined : () => q.refetch()} />
        <div className="pb-8 text-center">
          <Button asChild variant="outline" size="sm">
            <Link to="/groups">Back to groups</Link>
          </Button>
        </div>
      </Card>
    );
  }

  const g = q.data;
  const me = g.members.find((m) => m.isMe);

  return (
    <div className="space-y-6">
      <Link to="/groups" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft className="size-4" /> Groups
      </Link>
      <PageHeader
        title={g.name}
        description={g.description ?? undefined}
        actions={
          <Button variant="ghost" size="sm" onClick={() => setLeaveOpen(true)}>
            <LogOut /> {g.isOwner ? "Close group" : "Leave group"}
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          <MembersCard g={g} />
          <ChallengesCard g={g} onNew={() => setChallengeOpen(true)} onUpdate={setData} />
          <PostsCard g={g} onUpdate={setData} />
        </div>
        <div className="space-y-6">
          {me && <SharingCard groupId={id} me={me} onUpdate={setData} />}
          {g.isOwner && <InviteCard g={g} onUpdate={setData} />}
          <Card className="p-5">
            <p className="flex items-start gap-2 text-sm text-muted">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent-strong" />
              {g.privacy} No rankings - challenges count the whole group's progress together.
            </p>
          </Card>
        </div>
      </div>

      <ChallengeDialog open={challengeOpen} onOpenChange={setChallengeOpen} groupId={id} onCreated={setData} />
      <ConfirmDialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        title={g.isOwner ? "Close this group?" : "Leave this group?"}
        description={
          g.isOwner
            ? "You're the owner, so leaving closes the group for everyone. Posts and challenges will be removed. This can't be undone."
            : "Your shared numbers will no longer be visible to the group. You can rejoin later with an invite code."
        }
        confirmLabel={g.isOwner ? "Close group" : "Leave"}
        loading={leave.isPending}
        onConfirm={() => leave.mutate()}
      />
    </div>
  );
}

// ---------------------------------------------------------------- members

function MembersCard({ g }: { g: GroupDetailData }) {
  const cheer = useAction((displayName: string) => http.post<void>(`/groups/${g.id}/cheer`, { displayName }), {
    success: (_d) => undefined,
  });
  const shown = (v: number | null, fmt: (n: number) => string) =>
    v === null ? <span className="text-muted">not shared</span> : <span className="font-semibold tabular">{fmt(v)}</span>;

  return (
    <Card>
      <CardHeader
        title={<span className="flex items-center gap-2"><Users className="size-4" /> Members</span>}
        description={`${g.members.length} of ${g.maxMembers} · numbers for this week`}
      />
      <ul className="divide-y divide-border px-5 pb-2">
        {g.members.map((m) => (
          <li key={m.displayName + m.joinedAt} className="flex flex-wrap items-center gap-3 py-3">
            <Avatar name={m.displayName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {m.displayName}
                {m.isMe && <span className="text-muted"> (you)</span>}
                {m.role === "OWNER" && <Pill className="ml-2 bg-accent-soft text-accent-strong">Owner</Pill>}
              </p>
              <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                <span>Focus {shown(m.focusMinutesThisWeek, minutes)}</span>
                <span>Habits {shown(m.habitDaysThisWeek, (n) => `${n} days`)}</span>
                <span>Learning {shown(m.learningMinutesThisWeek, minutes)}</span>
              </p>
            </div>
            {!m.isMe && (
              <Button
                size="sm"
                variant="outline"
                loading={cheer.isPending && cheer.variables === m.displayName}
                onClick={() => cheer.mutate(m.displayName, { onSuccess: () => toast.success(`Cheer sent to ${m.displayName}`) })}
              >
                <Heart /> Cheer
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------- sharing / invite

function SharingCard({ groupId, me, onUpdate }: { groupId: string; me: Member; onUpdate: (g: GroupDetailData) => void }) {
  const update = useAction(
    (v: { shareFocus: boolean; shareHabits: boolean; shareLearning: boolean }) => http.put<GroupDetailData>(`/groups/${groupId}/sharing`, v),
    { success: "Sharing updated", onSuccess: onUpdate },
  );
  const current = { shareFocus: me.shareFocus, shareHabits: me.shareHabits, shareLearning: me.shareLearning };
  const rows: { key: keyof typeof current; label: string; hint: string }[] = [
    { key: "shareFocus", label: "Focus minutes", hint: "Total time in focus sessions this week" },
    { key: "shareHabits", label: "Habit days", hint: "Days with at least one habit kept" },
    { key: "shareLearning", label: "Learning minutes", hint: "Total learning time this week" },
  ];
  return (
    <Card className="p-5">
      <h2 className="text-[15px] font-semibold">What I share</h2>
      <p className="mt-0.5 text-sm text-muted">Only these weekly totals - never details. Off by default.</p>
      <ul className="mt-4 space-y-3">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center justify-between gap-3">
            <label htmlFor={`share-${r.key}`} className="min-w-0 cursor-pointer">
              <span className="block text-sm font-medium">{r.label}</span>
              <span className="block text-xs text-muted">{r.hint}</span>
            </label>
            <Switch
              id={`share-${r.key}`}
              checked={current[r.key]}
              disabled={update.isPending}
              onCheckedChange={(v) => update.mutate({ ...current, [r.key]: v })}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function InviteCard({ g, onUpdate }: { g: GroupDetailData; onUpdate: (g: GroupDetailData) => void }) {
  const regen = useAction(() => http.post<GroupDetailData>(`/groups/${g.id}/invite-code`), {
    success: "New invite code - the old one no longer works",
    onSuccess: onUpdate,
  });
  const copy = async () => {
    if (!g.inviteCode) return;
    try {
      await navigator.clipboard.writeText(g.inviteCode);
      toast.success("Invite code copied");
    } catch {
      toast.error("Couldn't copy - select the code and copy it manually");
    }
  };
  return (
    <Card className="p-5">
      <h2 className="text-[15px] font-semibold">Invite code</h2>
      <p className="mt-0.5 text-sm text-muted">Share it privately with people you'd like to invite.</p>
      <div className="mt-3 flex items-center gap-2">
        <code className="flex-1 select-all rounded-xl bg-surface-2 px-3 py-2 text-center font-mono text-lg tracking-[0.2em]">{g.inviteCode ?? "—"}</code>
        <Button size="icon" variant="outline" aria-label="Copy invite code" onClick={copy} disabled={!g.inviteCode}>
          <Copy />
        </Button>
      </div>
      <Button size="sm" variant="ghost" className="mt-2" onClick={() => regen.mutate()} loading={regen.isPending}>
        {!regen.isPending && <RefreshCw />} New code
      </Button>
    </Card>
  );
}

// ---------------------------------------------------------------- challenges

function ChallengesCard({ g, onNew, onUpdate }: { g: GroupDetailData; onNew: () => void; onUpdate: (g: GroupDetailData) => void }) {
  const qc = useQueryClient();
  const part = useAction(
    (v: { cid: string; join: boolean }) => http.post<GroupDetailData>(`/groups/challenges/${v.cid}/participation`, { join: v.join }),
    {
      success: (_d) => undefined,
      onSuccess: (d, v) => {
        if (d && typeof d === "object" && "members" in d) onUpdate(d);
        else qc.invalidateQueries({ queryKey: ["group", g.id] });
        toast.success(v.join ? "You joined the challenge" : "You left the challenge");
      },
    },
  );
  return (
    <Card>
      <CardHeader
        title={<span className="flex items-center gap-2"><Target className="size-4" /> Group challenges</span>}
        description="Everyone's progress adds up together."
        action={
          <Button size="sm" variant="secondary" onClick={onNew}>
            <Plus /> New
          </Button>
        }
      />
      <div className="p-5">
        {g.challenges.length === 0 ? (
          <p className="text-sm text-muted">No challenges yet. A shared target - like 1,000 focus minutes this week - can be a gentle boost.</p>
        ) : (
          <ul className="space-y-4">
            {g.challenges.map((c: Challenge) => (
              <li key={c.id} className="rounded-2xl border border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{c.title}</p>
                    <p className="text-xs text-muted">
                      {METRICS.find((m) => m.value === c.metric)?.label ?? c.metric} · {shortDate(c.startDate)} - {shortDate(c.endDate)} · {c.participants}{" "}
                      taking part
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={c.joined ? "ghost" : "accent"}
                    loading={part.isPending && part.variables?.cid === c.id}
                    onClick={() => part.mutate({ cid: c.id, join: !c.joined })}
                  >
                    {c.joined ? "Leave" : "Join"}
                  </Button>
                </div>
                <ProgressBar value={c.target ? (c.groupProgress / c.target) * 100 : 0} className="mt-3 h-3" label={`${c.title} group progress`} />
                <p className="mt-1.5 flex flex-wrap justify-between gap-2 text-xs text-muted">
                  <span>
                    Together: <span className="font-semibold text-fg tabular">{metricValue(c.metric, c.groupProgress)}</span> of {metricValue(c.metric, c.target)}
                  </span>
                  {c.myProgress !== null && <span>Your part: {metricValue(c.metric, c.myProgress)}</span>}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function ChallengeDialog({
  open,
  onOpenChange,
  groupId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  groupId: string;
  onCreated: (g: GroupDetailData) => void;
}) {
  const today = isoDate();
  const [title, setTitle] = useState("");
  const [metric, setMetric] = useState<ChallengeMetric>("FOCUS_MINUTES");
  const [target, setTarget] = useState(600);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(addDays(today, 6));

  const create = useAction(
    () => http.post<GroupDetailData>(`/groups/${groupId}/challenges`, { title: title.trim(), metric, target, startDate, endDate }),
    {
      success: "Challenge created",
      onSuccess: (g) => {
        onCreated(g);
        onOpenChange(false);
        setTitle("");
      },
    },
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>New group challenge</DialogTitle>
          <DialogDescription>A shared target the whole group works toward together. Only members who join and share count.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4 overflow-y-auto px-5 pb-5"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <Field label="Title" htmlFor="ch-title" error={fieldError(create.error, "title")}>
            <Input id="ch-title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="1,000 focus minutes together" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Measure" htmlFor="ch-metric" error={fieldError(create.error, "metric")}>
              <Select id="ch-metric" value={metric} onChange={(e) => setMetric(e.target.value as ChallengeMetric)}>
                {METRICS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={metric === "HABIT_DAYS" ? "Target (days)" : "Target (minutes)"} htmlFor="ch-target" error={fieldError(create.error, "target")}>
              <Input id="ch-target" type="number" min={1} max={100000} required value={target} onChange={(e) => setTarget(Number(e.target.value))} />
            </Field>
            <Field label="Start" htmlFor="ch-start" error={fieldError(create.error, "startDate")}>
              <Input id="ch-start" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
            <Field label="End" htmlFor="ch-end" error={fieldError(create.error, "endDate")}>
              <Input id="ch-end" type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={create.isPending} disabled={!title.trim()}>
              Create challenge
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- posts

function PostsCard({ g, onUpdate }: { g: GroupDetailData; onUpdate: (g: GroupDetailData) => void }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<PostKind>("CHECKIN");
  const [body, setBody] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);

  const post = useAction(() => http.post<GroupDetailData>(`/groups/${g.id}/posts`, { kind, body: body.trim() }), {
    success: "Posted",
    onSuccess: (d) => {
      onUpdate(d);
      setBody("");
    },
  });
  const del = useAction((postId: string) => http.del<GroupDetailData>(`/groups/posts/${postId}`), {
    success: "Post deleted",
    onSuccess: (d) => {
      if (d && typeof d === "object" && "members" in d) onUpdate(d);
      else qc.invalidateQueries({ queryKey: ["group", g.id] });
      setDeleting(null);
    },
  });

  return (
    <Card>
      <CardHeader title="Group feed" description="Check in, share progress, encourage, or ask a question." />
      <div className="space-y-4 p-5">
        <form
          className="space-y-3 rounded-2xl bg-surface-2 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (body.trim()) post.mutate();
          }}
        >
          <Segmented size="sm" label="Post type" value={kind} onChange={setKind} options={POST_KINDS} />
          <label htmlFor="post-body" className="sr-only">
            Your post
          </label>
          <Textarea
            id="post-body"
            maxLength={1000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={kind === "QUESTION" ? "Ask the group..." : kind === "ENCOURAGE" ? "Say something kind..." : "How's it going?"}
            className="min-h-20 bg-surface"
          />
          {fieldError(post.error, "body") && (
            <p role="alert" className="text-[13px] text-danger">
              {fieldError(post.error, "body")}
            </p>
          )}
          <div className="flex justify-end">
            <Button type="submit" size="sm" variant="accent" loading={post.isPending} disabled={!body.trim()}>
              {!post.isPending && <Send />} Post
            </Button>
          </div>
        </form>

        {g.posts.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted">No posts yet. A short check-in is a nice way to start.</p>
        ) : (
          <ul className="space-y-3">
            {g.posts.map((p) => (
              <li key={p.id} className="flex gap-3">
                <Avatar name={p.author} size="sm" />
                <div className="min-w-0 flex-1 rounded-2xl border border-border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{p.author}</span>
                    <Pill className={cn(POST_TONE[p.kind] ?? POST_TONE.CHECKIN)}>{POST_KINDS.find((k) => k.value === p.kind)?.label ?? p.kind}</Pill>
                    <span className="text-xs text-muted">{timeAgo(p.createdAt)}</span>
                    {p.mine && (
                      <Button size="icon-sm" variant="ghost" className="ml-auto" aria-label="Delete post" onClick={() => setDeleting(p.id)}>
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm">{p.body}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Note>Posts are visible to members of this group only.</Note>
      </div>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this post?"
        confirmLabel="Delete"
        loading={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </Card>
  );
}
