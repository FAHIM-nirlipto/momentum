import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, MailWarning } from "lucide-react";
import { ApiError, errorMessage, http } from "@/lib/api";
import type { Profile } from "@/lib/types";
import { dateLabel } from "@/lib/format";
import { useAuth } from "@/stores/auth";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { AVATARS, PlantAvatar } from "./PlantAvatar";
import { refreshMe, Section, TabError, TabSkeleton } from "./shared";

const PASSWORD_HINT = "At least 8 characters with a letter and a number.";

function ProfileForm({ profile }: { profile: Profile }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ displayName: profile.displayName, bio: profile.bio ?? "", avatar: profile.avatar });
  useEffect(() => setForm({ displayName: profile.displayName, bio: profile.bio ?? "", avatar: profile.avatar }), [profile]);

  const save = useMutation({
    mutationFn: () => http.put<Profile>("/users/me/profile", { displayName: form.displayName.trim(), bio: form.bio.trim() || null, avatar: form.avatar }),
    onSuccess: async (p) => {
      qc.setQueryData(["settings", "profile"], p);
      toast.success("Profile saved");
      await refreshMe();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const fields = save.error instanceof ApiError ? save.error.fields : {};
  const dirty = form.displayName !== profile.displayName || form.bio !== (profile.bio ?? "") || form.avatar !== profile.avatar;

  return (
    <Section title="Profile" description={`@${profile.username} · member since ${dateLabel(profile.memberSince)}`}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="flex items-center gap-4">
          <PlantAvatar code={form.avatar} className="size-16" />
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-semibold">{form.displayName || profile.username}</p>
            <p className="truncate text-sm text-muted">{profile.email}</p>
          </div>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Avatar</legend>
          <div role="radiogroup" aria-label="Avatar" className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {AVATARS.map((a) => (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={form.avatar === a}
                aria-label={a}
                onClick={() => setForm({ ...form, avatar: a })}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-1 rounded-2xl border p-2 text-[11px] capitalize text-muted transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  form.avatar === a ? "border-accent bg-accent-soft text-accent-strong" : "border-transparent hover:bg-surface-2",
                )}
              >
                <PlantAvatar code={a} className="size-11" />
                {a}
              </button>
            ))}
          </div>
          {fields.avatar && <p role="alert" className="mt-1 text-[13px] text-danger">{fields.avatar}</p>}
        </fieldset>
        <Field label="Display name" htmlFor="displayName" error={fields.displayName}>
          <Input id="displayName" value={form.displayName} maxLength={60} required onChange={(e) => setForm({ ...form, displayName: e.target.value })} aria-invalid={!!fields.displayName} />
        </Field>
        <Field label="Bio" htmlFor="bio" error={fields.bio} hint="Optional, up to 500 characters.">
          <Textarea id="bio" value={form.bio} maxLength={500} onChange={(e) => setForm({ ...form, bio: e.target.value })} aria-invalid={!!fields.bio} />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" variant="accent" loading={save.isPending} disabled={!dirty || !form.displayName.trim()}>Save profile</Button>
        </div>
      </form>
    </Section>
  );
}

function PasswordForm() {
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [mismatch, setMismatch] = useState(false);
  const change = useMutation({
    mutationFn: () => http.post<void>("/auth/change-password", { currentPassword: form.currentPassword, newPassword: form.newPassword }),
    onSuccess: () => {
      toast.success("Password changed. Other devices have been signed out.");
      setForm({ currentPassword: "", newPassword: "", confirm: "" });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const fields = change.error instanceof ApiError ? change.error.fields : {};
  const generalError = change.error instanceof ApiError && Object.keys(change.error.fields).length === 0 ? errorMessage(change.error) : undefined;

  return (
    <Section title="Change password">
      <form
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (form.newPassword !== form.confirm) {
            setMismatch(true);
            return;
          }
          setMismatch(false);
          change.mutate();
        }}
      >
        <Field label="Current password" htmlFor="currentPassword" error={fields.currentPassword ? `Current password ${fields.currentPassword}` : generalError} className="sm:col-span-2">
          <Input id="currentPassword" type="password" autoComplete="current-password" required value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
        </Field>
        <Field label="New password" htmlFor="newPassword" error={fields.newPassword ? `New password ${fields.newPassword}` : undefined} hint={PASSWORD_HINT}>
          <Input id="newPassword" type="password" autoComplete="new-password" minLength={8} required value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
        </Field>
        <Field label="Confirm new password" htmlFor="confirmPassword" error={mismatch ? "The passwords don't match." : undefined}>
          <Input id="confirmPassword" type="password" autoComplete="new-password" required value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} aria-invalid={mismatch} />
        </Field>
        <div className="flex justify-end sm:col-span-2">
          <Button type="submit" variant="accent" loading={change.isPending}>Change password</Button>
        </div>
      </form>
    </Section>
  );
}

function EmailStatus() {
  const user = useAuth((s) => s.user);
  const resend = useMutation({
    mutationFn: () => http.post<void>("/auth/resend-verification"),
    onSuccess: () => toast.success("Verification email sent. Check your inbox."),
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (!user) return null;
  return (
    <Section title="Email">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {user.emailVerified ? <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden /> : <MailWarning className="size-5 shrink-0 text-warning" aria-hidden />}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{user.email}</p>
            <p className="text-sm text-muted">{user.emailVerified ? "Verified" : "Not verified yet - verifying lets you recover your account."}</p>
          </div>
        </div>
        {!user.emailVerified && (
          <Button variant="outline" size="sm" loading={resend.isPending} onClick={() => resend.mutate()}>
            Resend verification email
          </Button>
        )}
      </div>
    </Section>
  );
}

export function ProfileTab() {
  const q = useQuery({ queryKey: ["settings", "profile"], queryFn: () => http.get<Profile>("/users/me/profile") });
  if (q.isLoading) return <TabSkeleton />;
  if (q.isError || !q.data) return <TabError error={q.error} onRetry={() => q.refetch()} />;
  return (
    <div className="space-y-6">
      <ProfileForm profile={q.data} />
      <EmailStatus />
      <PasswordForm />
    </div>
  );
}
