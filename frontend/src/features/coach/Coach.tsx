import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Beaker,
  Bot,
  Check,
  Heart,
  Lightbulb,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { http, ApiError, errorMessage } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import type { ChatReply, CoachStatus, Experiment, Recommendation } from "@/lib/types";
import { addDays, dateLabel, isoDate, label, shortDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import {
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  Pill,
  Segmented,
  Select,
  Skeleton,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/misc";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note } from "@/components/layout/Shared";
import { Markdown } from "@/components/Markdown";

// ---------------------------------------------------------------- local types

interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

interface ConversationDetail {
  id: string;
  title: string;
  createdAt: string;
  messages: { id: string; role: "USER" | "ASSISTANT"; content: string; mode: "AI" | "RULES" | null; createdAt: string }[];
}

interface ThreadMessage {
  key: string;
  role: "USER" | "ASSISTANT";
  content: string;
  mode: "AI" | "RULES" | null;
  actions?: { label: string; link: string }[];
  supportSuggested?: boolean;
  saved?: boolean;
}

type Metric = Experiment["metric"];

const METRICS: { value: Metric; label: string; unit: string; lowerIsBetter: boolean }[] = [
  { value: "FOCUS_MINUTES", label: "Focus minutes per day", unit: "min/day", lowerIsBetter: false },
  { value: "INTERRUPTIONS", label: "Interruptions per day", unit: "per day", lowerIsBetter: true },
  { value: "HABIT_CONSISTENCY", label: "Habit consistency", unit: "%", lowerIsBetter: false },
  { value: "ENTERTAINMENT_MINUTES", label: "Entertainment minutes per day", unit: "min/day", lowerIsBetter: true },
  { value: "LEARNING_MINUTES", label: "Learning minutes per day", unit: "min/day", lowerIsBetter: false },
];

const metricInfo = (m: string) => METRICS.find((x) => x.value === m) ?? METRICS[0];

const STARTERS = [
  "I can't focus for more than 10 minutes",
  "I waste too much time on social media",
  "I want to become a skilled Java developer",
  "Help me plan tomorrow",
];

function fieldError(err: unknown, f: string): string | undefined {
  return err instanceof ApiError ? err.fields[f] : undefined;
}

function formatMetric(metric: string, v: number | null | undefined): string {
  if (v === null || v === undefined) return "—";
  const info = metricInfo(metric);
  const n = Math.round(Number(v) * 10) / 10;
  return info.unit === "%" ? `${n}%` : `${n} ${info.unit}`;
}

// ---------------------------------------------------------------- screen

type TabKey = "chat" | "recommendations" | "experiments";

export default function Coach() {
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<TabKey>("chat");
  const [expOpen, setExpOpen] = useState(false);
  const [expMetric, setExpMetric] = useState<Metric>("FOCUS_MINUTES");

  const status = useQuery({ queryKey: ["coach", "status"], queryFn: () => http.get<CoachStatus>("/coach/status") });

  // ?experiment=FOCUS_MINUTES opens the experiment dialog (used by coach reply actions)
  useEffect(() => {
    const m = params.get("experiment");
    if (!m) return;
    if (METRICS.some((x) => x.value === m)) {
      setExpMetric(m as Metric);
      setTab("experiments");
      setExpOpen(true);
    }
    const next = new URLSearchParams(params);
    next.delete("experiment");
    setParams(next, { replace: true });
  }, [params, setParams]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Coach"
        title="Your coach"
        description="Practical suggestions built from your own records: focus, habits, plans and learning."
        actions={status.data ? <ModeBadge mode={status.data.mode} /> : null}
      />

      <StatusCard status={status.data} loading={status.isLoading} error={status.isError} onRetry={() => status.refetch()} />

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <TabsList>
            <TabsTrigger value="chat">
              <MessageCircle /> Chat
            </TabsTrigger>
            <TabsTrigger value="recommendations">
              <Lightbulb /> Suggestions
            </TabsTrigger>
            <TabsTrigger value="experiments">
              <Beaker /> Experiments
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="chat" className="mt-5">
          <ChatTab status={status.data} />
        </TabsContent>
        <TabsContent value="recommendations" className="mt-5">
          <RecommendationsTab />
        </TabsContent>
        <TabsContent value="experiments" className="mt-5">
          <ExperimentsTab
            onNew={() => {
              setExpMetric("FOCUS_MINUTES");
              setExpOpen(true);
            }}
          />
        </TabsContent>
      </Tabs>

      <ExperimentDialog open={expOpen} onOpenChange={setExpOpen} initialMetric={expMetric} />
    </div>
  );
}

function ModeBadge({ mode }: { mode: "AI" | "RULES" }) {
  return mode === "AI" ? (
    <Pill className="bg-accent-soft text-accent-strong">
      <Sparkles className="size-3" /> AI coach
    </Pill>
  ) : (
    <Pill className="bg-surface-2 text-muted">
      <Bot className="size-3" /> Rules-based coach (works without AI)
    </Pill>
  );
}

function StatusCard({ status, loading, error, onRetry }: { status?: CoachStatus; loading: boolean; error: boolean; onRetry: () => void }) {
  if (loading) return <Skeleton className="h-24 rounded-3xl" />;
  if (error || !status) {
    return (
      <Card>
        <ErrorState message="We couldn't check the coach status." onRetry={onRetry} />
      </Card>
    );
  }
  let why: string;
  if (status.mode === "AI") {
    why = `Replies are written by ${status.provider}${status.model ? ` (${status.model})` : ""}, using summaries of your records.`;
  } else if (!status.configured) {
    why = "No AI provider is switched on for this server, so the coach uses clear rules based on your records and behaviour-change principles.";
  } else if (!status.entitled) {
    why = "The AI coach isn't part of your current plan. The rules-based coach is free and uses the same records.";
  } else if (!status.userEnabled) {
    why = "You turned AI off in Settings. The rules-based coach keeps working with your records.";
  } else {
    why = "The AI provider isn't reachable right now, so the rules-based coach is answering.";
  }
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-strong">
          {status.mode === "AI" ? <Sparkles className="size-5" /> : <Bot className="size-5" />}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold">{status.mode === "AI" ? "AI coach" : "Rules-based coach (works without AI)"}</p>
          <p className="text-sm text-muted">{why}</p>
          <p className="flex items-start gap-1.5 pt-1 text-xs text-muted">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
            The coach only uses summaries of your records, never your journal text.
            {!status.historyEnabled && " Chat history is off, so conversations are not stored."}
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/settings">Coach settings</Link>
        </Button>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- chat

function ChatTab({ status }: { status?: CoachStatus }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [input, setInput] = useState("");
  const [loadingThread, setLoadingThread] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<ConversationSummary | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const convs = useQuery({
    queryKey: ["coach", "conversations"],
    queryFn: () => http.get<ConversationSummary[]>("/coach/conversations"),
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const send = useAction(
    (vars: { message: string; conversationId: string | null }) =>
      http.post<ChatReply>("/coach/chat", { conversationId: vars.conversationId ?? undefined, message: vars.message }),
    {
      invalidate: [["coach", "conversations"]],
      onSuccess: (r) => {
        if (r.conversationId) setActiveId(r.conversationId);
        setMessages((m) => [
          ...m,
          {
            key: `a-${Date.now()}`,
            role: "ASSISTANT",
            content: r.reply,
            mode: r.mode,
            actions: r.actions,
            supportSuggested: r.supportSuggested,
            saved: r.saved,
          },
        ]);
      },
    },
  );

  const delOne = useAction((id: string) => http.del<void>(`/coach/conversations/${id}`), {
    invalidate: [["coach", "conversations"]],
    success: "Conversation deleted",
    onSuccess: (_d, id) => {
      if (id === activeId) startNew();
      setConfirmDelete(null);
    },
  });

  const delAll = useAction(() => http.del<{ deleted: number }>("/coach/conversations"), {
    invalidate: [["coach", "conversations"]],
    success: (d) => `Deleted ${d?.deleted ?? 0} conversation${d?.deleted === 1 ? "" : "s"}`,
    onSuccess: () => {
      startNew();
      setConfirmAll(false);
    },
  });

  function startNew() {
    setActiveId(null);
    setMessages([]);
    setInput("");
  }

  async function open(id: string) {
    if (id === activeId) return;
    setLoadingThread(true);
    try {
      const c = await http.get<ConversationDetail>(`/coach/conversations/${id}`);
      setActiveId(c.id);
      setMessages(c.messages.map((m) => ({ key: m.id, role: m.role, content: m.content, mode: m.mode })));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoadingThread(false);
    }
  }

  function submit(text: string) {
    const message = text.trim();
    if (!message || send.isPending) return;
    setMessages((m) => [...m, { key: `u-${Date.now()}`, role: "USER", content: message, mode: null }]);
    setInput("");
    send.mutate({ message, conversationId: activeId });
  }

  const list = convs.data ?? [];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_1fr]">
      {/* conversation list */}
      <Card className="order-2 p-4 lg:order-1 lg:self-start">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Conversations</h2>
          <Button size="sm" variant="secondary" onClick={startNew}>
            <Plus /> New
          </Button>
        </div>
        {convs.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : convs.isError ? (
          <ErrorState message="Couldn't load conversations." onRetry={() => convs.refetch()} />
        ) : list.length === 0 ? (
          <p className="py-4 text-sm text-muted">
            {status && !status.historyEnabled ? "History is off - conversations aren't stored." : "No saved conversations yet."}
          </p>
        ) : (
          <ul className="space-y-1">
            {list.map((c) => (
              <li key={c.id} className="group flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => open(c.id)}
                  className={cn(
                    "min-w-0 flex-1 cursor-pointer rounded-xl px-3 py-2 text-left transition-colors hover:bg-surface-2",
                    c.id === activeId && "bg-surface-2",
                  )}
                >
                  <span className="block truncate text-sm font-medium">{c.title || "Conversation"}</span>
                  <span className="block text-xs text-muted">{timeAgo(c.updatedAt ?? c.createdAt)}</span>
                </button>
                <Button size="icon-sm" variant="ghost" aria-label={`Delete conversation ${c.title}`} onClick={() => setConfirmDelete(c)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {list.length > 0 && (
          <Button size="sm" variant="ghost" className="mt-3 w-full text-muted" onClick={() => setConfirmAll(true)}>
            <Trash2 /> Delete all
          </Button>
        )}
      </Card>

      {/* thread */}
      <Card className="order-1 flex min-h-[420px] flex-col lg:order-2">
        <div className="flex-1 space-y-4 p-4 sm:p-5" aria-live="polite">
          {loadingThread ? (
            <Spinner />
          ) : messages.length === 0 ? (
            <div className="py-6">
              <EmptyState
                icon={<MessageCircle />}
                title="What would you like help with?"
                description="Pick a starter or write in your own words. The coach looks at summaries of your focus, habits, plans and learning."
              />
              <div className="flex flex-wrap justify-center gap-2">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => submit(s)}
                    className="cursor-pointer rounded-full border border-border bg-surface px-3.5 py-2 text-left text-sm hover:bg-surface-2"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => <MessageBubble key={m.key} m={m} />)
          )}
          {send.isPending && (
            <div className="flex items-center gap-2 text-sm text-muted">
              <span className="size-2 animate-pulse rounded-full bg-accent" /> Thinking about your records...
            </div>
          )}
          <div ref={endRef} />
        </div>
        <form
          className="flex items-end gap-2 border-t border-border p-3 sm:p-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit(input);
          }}
        >
          <label htmlFor="coach-input" className="sr-only">
            Message the coach
          </label>
          <Textarea
            id="coach-input"
            value={input}
            maxLength={2000}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit(input);
              }
            }}
            placeholder="Ask about focus, habits, planning or learning..."
            className="min-h-11 flex-1"
            rows={1}
          />
          <Button type="submit" variant="accent" size="icon" aria-label="Send" loading={send.isPending} disabled={!input.trim()}>
            {!send.isPending && <Send />}
          </Button>
        </form>
      </Card>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Delete this conversation?"
        description="It will be removed permanently."
        confirmLabel="Delete"
        loading={delOne.isPending}
        onConfirm={() => confirmDelete && delOne.mutate(confirmDelete.id)}
      />
      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title="Delete all conversations?"
        description="Every saved coach conversation will be removed permanently. Suggestions and experiments are kept."
        confirmLabel="Delete all"
        loading={delAll.isPending}
        onConfirm={() => delAll.mutate()}
      />
    </div>
  );
}

function MessageBubble({ m }: { m: ThreadMessage }) {
  if (m.role === "USER") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-3xl rounded-br-lg bg-accent px-4 py-2.5 text-[15px] text-accent-fg">{m.content}</div>
      </div>
    );
  }
  return (
    <div className="flex justify-start">
      <div className="max-w-[92%] space-y-3">
        <div className="rounded-3xl rounded-bl-lg bg-surface-2 px-4 py-3 text-[15px]">
          {m.mode && (
            <Pill className={cn("mb-2", m.mode === "AI" ? "bg-accent-soft text-accent-strong" : "bg-surface text-muted")}>
              {m.mode === "AI" ? "AI" : "Rules"}
            </Pill>
          )}
          <Markdown source={m.content} />
        </div>
        {m.actions && m.actions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {m.actions.map((a) => (
              <Button key={a.link + a.label} asChild size="sm" variant="outline">
                <Link to={a.link}>
                  {a.label} <ArrowRight />
                </Link>
              </Button>
            ))}
          </div>
        )}
        {m.supportSuggested && (
          <div className="rounded-2xl border border-border bg-info-soft p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold text-info">
              <Heart className="size-4" /> You don't have to carry this alone
            </p>
            <p className="mt-1 text-fg">
              If things feel heavy, talking with someone you trust - a friend, family member, doctor or counsellor - can really help. If you
              are in danger or thinking about harming yourself, please contact local emergency services or a crisis line right away.
            </p>
          </div>
        )}
        {m.saved === false && <Note>History is off - nothing was stored.</Note>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- recommendations

function RecommendationsTab() {
  const [show, setShow] = useState<"open" | "all">("open");
  const all = show === "all";
  const recs = useQuery({
    queryKey: ["coach", "recommendations", all],
    queryFn: () => http.get<Recommendation[]>("/coach/recommendations", { all }),
  });
  const refresh = useAction(() => http.post<Recommendation[]>("/coach/recommendations/refresh"), {
    invalidate: [["coach", "recommendations"], ["dashboard"]],
    success: "Suggestions updated from your latest records",
  });
  const decide = useAction(
    (v: { id: string; status: "ACCEPTED" | "DISMISSED" | "DONE" }) => http.post(`/coach/recommendations/${v.id}/decision`, { status: v.status }),
    {
      invalidate: [["coach", "recommendations"], ["dashboard"]],
      success: (_d) => undefined,
    },
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Which suggestions"
          value={show}
          onChange={setShow}
          options={[
            { value: "open", label: "Open" },
            { value: "all", label: "All" },
          ]}
        />
        <Button variant="outline" size="sm" onClick={() => refresh.mutate()} loading={refresh.isPending}>
          {!refresh.isPending && <RefreshCw />} Refresh
        </Button>
      </div>

      {recs.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Skeleton className="h-52 rounded-3xl" />
          <Skeleton className="h-52 rounded-3xl" />
        </div>
      ) : recs.isError ? (
        <Card>
          <ErrorState message={errorMessage(recs.error)} onRetry={() => recs.refetch()} />
        </Card>
      ) : (recs.data ?? []).length === 0 ? (
        <Card>
          <EmptyState
            icon={<Lightbulb />}
            title={all ? "No suggestions yet" : "Nothing open right now"}
            description="Suggestions appear as you record focus sessions, habits, plans and learning. Refresh to check your latest records."
            action={
              <Button variant="accent" onClick={() => refresh.mutate()} loading={refresh.isPending}>
                Check for suggestions
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {(recs.data ?? []).map((r) => (
            <Card key={r.id} className="flex flex-col p-5">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Pill className="bg-surface-2 text-muted">{label(r.kind)}</Pill>
                <Pill className={r.source === "AI" ? "bg-accent-soft text-accent-strong" : "bg-surface-2 text-muted"}>
                  {r.source === "AI" ? "AI" : "Rules"}
                </Pill>
                {r.status !== "PENDING" && (
                  <Pill className={r.status === "DISMISSED" ? "bg-surface-2 text-muted" : "bg-success-soft text-success"}>{label(r.status)}</Pill>
                )}
              </div>
              <h3 className="font-semibold">{r.title}</h3>
              <p className="mt-1 text-sm">{r.body}</p>
              <dl className="mt-3 space-y-2 text-sm">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">What we noticed</dt>
                  <dd>{r.observation}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Why</dt>
                  <dd>{r.reason}</dd>
                </div>
              </dl>
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                {r.actionLink && (
                  <Button asChild size="sm" variant="secondary">
                    <Link to={r.actionLink}>
                      Go <ArrowRight />
                    </Link>
                  </Button>
                )}
                {r.status === "PENDING" && (
                  <Button
                    size="sm"
                    variant="accent"
                    loading={decide.isPending && decide.variables?.id === r.id && decide.variables.status === "ACCEPTED"}
                    onClick={() => decide.mutate({ id: r.id, status: "ACCEPTED" }, { onSuccess: () => toast.success("Accepted - give it a try") })}
                  >
                    Accept
                  </Button>
                )}
                {(r.status === "PENDING" || r.status === "ACCEPTED") && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={decide.isPending && decide.variables?.id === r.id && decide.variables.status === "DONE"}
                      onClick={() => decide.mutate({ id: r.id, status: "DONE" }, { onSuccess: () => toast.success("Marked as done") })}
                    >
                      <Check /> Done
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={decide.isPending && decide.variables?.id === r.id && decide.variables.status === "DISMISSED"}
                      onClick={() => decide.mutate({ id: r.id, status: "DISMISSED" }, { onSuccess: () => toast.success("Dismissed") })}
                    >
                      <X /> Dismiss
                    </Button>
                  </>
                )}
              </div>
              <Note className="mt-3">Suggested {shortDate(r.createdAt)}</Note>
            </Card>
          ))}
        </div>
      )}
      <Note>Suggestions come from your own records. Accepting or dismissing only changes this list - nothing else is changed for you.</Note>
    </div>
  );
}

// ---------------------------------------------------------------- experiments

function ExperimentsTab({ onNew }: { onNew: () => void }) {
  const exps = useQuery({ queryKey: ["coach", "experiments"], queryFn: () => http.get<Experiment[]>("/coach/experiments") });
  const [finishing, setFinishing] = useState<Experiment | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">
          Try one change for a few days and compare it with the same number of days before it. Small, honest tests beat big resolutions.
        </p>
        <Button variant="accent" size="sm" onClick={onNew}>
          <Plus /> New experiment
        </Button>
      </div>
      {exps.isLoading ? (
        <Skeleton className="h-40 rounded-3xl" />
      ) : exps.isError ? (
        <Card>
          <ErrorState message={errorMessage(exps.error)} onRetry={() => exps.refetch()} />
        </Card>
      ) : (exps.data ?? []).length === 0 ? (
        <Card>
          <EmptyState
            icon={<Beaker />}
            title="No experiments yet"
            description="For example: phone in another room during focus for 7 days, and see what happens to your focus minutes."
            action={
              <Button variant="accent" onClick={onNew}>
                Start an experiment
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {(exps.data ?? []).map((e) => (
            <ExperimentCard key={e.id} e={e} onFinish={() => setFinishing(e)} />
          ))}
        </div>
      )}
      <Note>
        Baseline = your daily average over the same number of days right before the experiment. Habit consistency is a percentage of scheduled
        habit days kept. A change in one number isn't proof of cause - it's a useful signal.
      </Note>
      <FinishDialog experiment={finishing} onClose={() => setFinishing(null)} />
    </div>
  );
}

function ExperimentCard({ e, onFinish }: { e: Experiment; onFinish: () => void }) {
  const info = metricInfo(e.metric);
  const running = e.status === "RUNNING";
  const after = running ? e.current : e.result;
  return (
    <Card className="flex flex-col p-5">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Pill
          className={
            running ? "bg-accent-soft text-accent-strong" : e.status === "FINISHED" ? "bg-success-soft text-success" : "bg-surface-2 text-muted"
          }
        >
          {running ? "Running" : e.status === "FINISHED" ? "Finished" : "Stopped"}
        </Pill>
        <span className="text-xs text-muted">
          {dateLabel(e.startDate)} - {dateLabel(e.endDate)}
        </span>
      </div>
      <h3 className="font-semibold">{e.title}</h3>
      <p className="mt-1 text-sm">
        <span className="text-muted">Change: </span>
        {e.action}
      </p>
      {e.hypothesis && (
        <p className="mt-1 text-sm">
          <span className="text-muted">Expectation: </span>
          {e.hypothesis}
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-surface-2 p-3">
          <p className="text-xs text-muted">Before (baseline)</p>
          <p className="font-display text-xl font-semibold tabular">{formatMetric(e.metric, e.baseline)}</p>
        </div>
        <div className="rounded-2xl bg-surface-2 p-3">
          <p className="text-xs text-muted">{running ? "So far" : "During"}</p>
          <p className="font-display text-xl font-semibold tabular">{formatMetric(e.metric, after)}</p>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">
        {info.label}
        {info.lowerIsBetter ? " (lower is the goal)" : ""}
      </p>
      {!running && e.helped !== null && (
        <p className={cn("mt-3 rounded-2xl px-3 py-2 text-sm", e.helped ? "bg-success-soft text-success" : "bg-surface-2 text-fg")}>
          {e.helped ? "It looks like this helped." : "No clear improvement this time - that's useful to know too."}
        </p>
      )}
      {e.note && <p className="mt-2 text-sm text-muted">Note: {e.note}</p>}
      {running && (
        <div className="mt-auto pt-4">
          <Button size="sm" variant="outline" onClick={onFinish}>
            Finish or stop
          </Button>
        </div>
      )}
    </Card>
  );
}

function ExperimentDialog({ open, onOpenChange, initialMetric }: { open: boolean; onOpenChange: (o: boolean) => void; initialMetric: Metric }) {
  const today = isoDate();
  const [form, setForm] = useState({ title: "", hypothesis: "", action: "", metric: initialMetric as Metric, startDate: today, endDate: addDays(today, 6) });

  useEffect(() => {
    if (open) {
      const t = isoDate();
      setForm({ title: "", hypothesis: "", action: "", metric: initialMetric, startDate: t, endDate: addDays(t, 6) });
      create.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMetric]);

  const create = useAction(
    () =>
      http.post<Experiment[]>("/coach/experiments", {
        ...form,
        title: form.title.trim(),
        action: form.action.trim(),
        hypothesis: form.hypothesis.trim() || null,
      }),
    {
      invalidate: [["coach", "experiments"]],
      success: "Experiment started",
      onSuccess: () => onOpenChange(false),
    },
  );
  const err = create.error;
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>New experiment</DialogTitle>
          <DialogDescription>One change, a few days, one number to watch. Runs 1 to 60 days.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4 overflow-y-auto px-5 pb-5"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <Field label="Name" htmlFor="exp-title" error={fieldError(err, "title")}>
            <Input id="exp-title" required maxLength={160} value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Phone-free focus week" />
          </Field>
          <Field label="What will you change?" htmlFor="exp-action" error={fieldError(err, "action")}>
            <Textarea
              id="exp-action"
              required
              maxLength={500}
              value={form.action}
              onChange={(e) => set("action", e.target.value)}
              placeholder="Phone stays in another room during every focus session"
              className="min-h-20"
            />
          </Field>
          <Field label="What do you expect? (optional)" htmlFor="exp-hyp" error={fieldError(err, "hypothesis")}>
            <Input id="exp-hyp" maxLength={500} value={form.hypothesis} onChange={(e) => set("hypothesis", e.target.value)} placeholder="Fewer interruptions, longer sessions" />
          </Field>
          <Field label="Number to watch" htmlFor="exp-metric" error={fieldError(err, "metric")}>
            <Select id="exp-metric" value={form.metric} onChange={(e) => set("metric", e.target.value as Metric)}>
              {METRICS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start" htmlFor="exp-start" error={fieldError(err, "startDate")}>
              <Input id="exp-start" type="date" required value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
            </Field>
            <Field label="End" htmlFor="exp-end" error={fieldError(err, "endDate")}>
              <Input id="exp-end" type="date" required value={form.endDate} onChange={(e) => set("endDate", e.target.value)} />
            </Field>
          </div>
          <Note>The baseline is calculated from the same number of days right before the start date.</Note>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={create.isPending}>
              Start experiment
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FinishDialog({ experiment, onClose }: { experiment: Experiment | null; onClose: () => void }) {
  const [note, setNote] = useState("");
  useEffect(() => setNote(""), [experiment?.id]);
  const finish = useAction(
    (abandon: boolean) => http.post<Experiment[]>(`/coach/experiments/${experiment!.id}/finish`, { note: note.trim() || null, abandon }),
    {
      invalidate: [["coach", "experiments"]],
      success: (_d) => undefined,
      onSuccess: (_d, abandon) => {
        toast.success(abandon ? "Experiment stopped" : "Experiment finished - see the result on the card");
        onClose();
      },
    },
  );
  return (
    <Dialog open={!!experiment} onOpenChange={(o) => !o && onClose()}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>Wrap up "{experiment?.title}"</DialogTitle>
          <DialogDescription>
            Finishing compares the days so far with your baseline. Stopping ends it without a result - plans change, and that's fine.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 px-5 pb-5">
          <Field label="What did you notice? (optional)" htmlFor="exp-note">
            <Textarea id="exp-note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-20" />
          </Field>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => finish.mutate(true)} loading={finish.isPending && finish.variables === true}>
              Stop without result
            </Button>
            <Button variant="accent" onClick={() => finish.mutate(false)} loading={finish.isPending && finish.variables === false}>
              Finish and compare
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
