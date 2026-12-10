import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { KeyRound, Plus, ShieldCheck, Users } from "lucide-react";
import { http, ApiError, errorMessage } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import type { GroupDetail, GroupSummary } from "@/lib/types";
import { shortDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Card, EmptyState, ErrorState, PageHeader, Pill, Skeleton } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Note } from "@/components/layout/Shared";

function fieldError(err: unknown, f: string): string | undefined {
  return err instanceof ApiError ? err.fields[f] : undefined;
}

export default function Groups() {
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["groups"], queryFn: () => http.get<GroupSummary[]>("/groups") });
  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState("");

  const join = useAction(() => http.post<GroupDetail>("/groups/join", { inviteCode: code.trim().toUpperCase() }), {
    invalidate: [["groups"]],
    success: (g) => `Welcome to ${g.name}`,
    onSuccess: (g) => navigate(`/groups/${g.id}`),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Together"
        title="Accountability groups"
        description="Small circles of people who encourage each other. Calm check-ins, shared goals, no rankings."
        actions={
          <Button variant="accent" onClick={() => setCreateOpen(true)}>
            <Plus /> New group
          </Button>
        }
      />

      <Card className="p-5">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-accent-strong" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold">How privacy works in groups</p>
            <p className="text-muted">
              Members only see the numbers you switch on (focus minutes, habit days or learning minutes this week) - all are off when you join.
              Journals, notes, distractions and goal details are never shared. There are no rankings or leaderboards; group challenges count everyone's
              progress together.
            </p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {q.isLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Skeleton className="h-32 rounded-3xl" />
              <Skeleton className="h-32 rounded-3xl" />
            </div>
          ) : q.isError ? (
            <Card>
              <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
            </Card>
          ) : (q.data ?? []).length === 0 ? (
            <Card>
              <EmptyState
                icon={<Users />}
                title="You're not in a group yet"
                description="Start one for a few friends or study partners, or join with an invite code."
                action={
                  <Button variant="accent" onClick={() => setCreateOpen(true)}>
                    Create a group
                  </Button>
                }
              />
            </Card>
          ) : (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(q.data ?? []).map((g) => (
                <li key={g.id}>
                  <Link to={`/groups/${g.id}`} className="block h-full">
                    <Card className="h-full p-5 transition-colors hover:bg-surface-2">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-semibold">{g.name}</h2>
                        {g.role === "OWNER" && <Pill className="bg-accent-soft text-accent-strong">Owner</Pill>}
                      </div>
                      {g.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{g.description}</p>}
                      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
                        <Users className="size-3.5" /> {g.members} of {g.maxMembers} members · since {shortDate(g.createdAt)}
                      </p>
                    </Card>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Card className="self-start p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold">
            <KeyRound className="size-4" /> Join with a code
          </h2>
          <form
            className="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) join.mutate();
            }}
          >
            <Field label="Invite code" htmlFor="join-code" error={fieldError(join.error, "inviteCode")} hint="Ask the group owner for it.">
              <Input
                id="join-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. RB3U6P7Y"
                maxLength={12}
                autoCapitalize="characters"
                autoComplete="off"
                className="uppercase tracking-widest"
              />
            </Field>
            <Button type="submit" variant="secondary" className="w-full" loading={join.isPending} disabled={code.trim().length < 6}>
              Join group
            </Button>
          </form>
        </Card>
      </div>

      <CreateGroupDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}

function CreateGroupDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [maxMembers, setMaxMembers] = useState(8);

  const create = useAction(
    () => http.post<GroupDetail>("/groups", { name: name.trim(), description: description.trim() || null, maxMembers }),
    {
      invalidate: [["groups"]],
      success: "Group created - share the invite code with your people",
      onSuccess: (g) => {
        onOpenChange(false);
        setName("");
        setDescription("");
        setMaxMembers(8);
        navigate(`/groups/${g.id}`);
      },
    },
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet>
        <DialogHeader>
          <DialogTitle>Create a group</DialogTitle>
          <DialogDescription>Small groups work best - between 2 and 20 people.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4 overflow-y-auto px-5 pb-5"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <Field label="Name" htmlFor="g-name" error={fieldError(create.error, "name")}>
            <Input id="g-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Morning study circle" />
          </Field>
          <Field label="What is it for? (optional)" htmlFor="g-desc" error={fieldError(create.error, "description")}>
            <Textarea id="g-desc" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-20" />
          </Field>
          <Field label="Maximum members" htmlFor="g-max" error={fieldError(create.error, "maxMembers")}>
            <Input id="g-max" type="number" min={2} max={20} value={maxMembers} onChange={(e) => setMaxMembers(Number(e.target.value))} />
          </Field>
          <Note>Members' numbers stay hidden until each person chooses to share them.</Note>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={create.isPending} disabled={!name.trim()}>
              Create group
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
