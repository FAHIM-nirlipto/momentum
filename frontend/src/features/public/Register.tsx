import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError, api, errorMessage } from "@/lib/api";
import type { AuthResponse } from "@/lib/types";
import { useAuth } from "@/stores/auth";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { AuthCard, PASSWORD_HINT } from "./AuthCard";

function browserZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

export default function Register() {
  const status = useAuth((s) => s.status);
  const setSession = useAuth((s) => s.setSession);
  const navigate = useNavigate();
  const [form, setForm] = useState({ displayName: "", username: "", email: "", password: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const register = useMutation({
    mutationFn: () => api<AuthResponse>("/auth/register", { method: "POST", body: { ...form, timezone: browserZone() }, anonymous: true }),
    onSuccess: (r) => {
      setSession(r);
      navigate("/onboarding", { replace: true });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const fields = register.error instanceof ApiError ? register.error.fields : {};

  // while the mutation is settling the session is already set, so only redirect visitors who arrived signed in
  if (status === "authenticated" && register.isIdle) return <Navigate to="/today" replace />;

  return (
    <AuthCard
      title="Start your momentum"
      subtitle="A free, private account. Your goals, habits and journal are visible only to you."
      footer={<>Already have an account? <Link to="/login" className="font-semibold text-accent-strong underline">Sign in</Link></>}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          register.mutate();
        }}
      >
        <Field label="Your name" htmlFor="displayName" error={fields.displayName}>
          <Input id="displayName" autoComplete="name" value={form.displayName} onChange={set("displayName")} maxLength={60} required autoFocus />
        </Field>
        <Field label="Username" htmlFor="username" error={fields.username} hint="3-20 letters, digits or underscores">
          <Input id="username" autoComplete="username" value={form.username} onChange={set("username")} pattern="[A-Za-z0-9_]{3,20}" required />
        </Field>
        <Field label="Email" htmlFor="email" error={fields.email}>
          <Input id="email" type="email" autoComplete="email" value={form.email} onChange={set("email")} required />
        </Field>
        <Field label="Password" htmlFor="password" error={fields.password} hint={PASSWORD_HINT}>
          <Input id="password" type="password" autoComplete="new-password" value={form.password} onChange={set("password")} minLength={8} required />
        </Field>
        <Button type="submit" variant="accent" className="w-full" loading={register.isPending}>Create account</Button>
      </form>
    </AuthCard>
  );
}
