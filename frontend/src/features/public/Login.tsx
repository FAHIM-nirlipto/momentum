import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import type { AuthResponse } from "@/lib/types";
import { useAuth } from "@/stores/auth";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { AuthCard } from "./AuthCard";

export default function Login() {
  const status = useAuth((s) => s.status);
  const user = useAuth((s) => s.user);
  const setSession = useAuth((s) => s.setSession);
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: string } };
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");

  const signIn = useMutation({
    mutationFn: () => api<AuthResponse>("/auth/login", { method: "POST", body: { login, password }, anonymous: true }),
    onSuccess: (r) => {
      setSession(r);
      navigate(!r.user.onboarded ? "/onboarding" : location.state?.from ?? "/today", { replace: true });
    },
    onError: (e) => toast.error(errorMessage(e, "Could not sign in. Please try again.")),
  });

  if (status === "authenticated" && !signIn.isSuccess) return <Navigate to={user?.onboarded ? "/today" : "/onboarding"} replace />;

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Sign in to pick up where you left off."
      footer={<>New here? <Link to="/register" className="font-semibold text-accent-strong underline">Create a free account</Link></>}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          signIn.mutate();
        }}
      >
        <Field label="Email or username" htmlFor="login">
          <Input id="login" autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} required autoFocus />
        </Field>
        <Field label="Password" htmlFor="password">
          <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <Button type="submit" variant="accent" className="w-full" loading={signIn.isPending}>Sign in</Button>
        <Link to="/forgot-password" className="block text-center text-sm text-muted hover:text-fg">Forgot your password?</Link>
      </form>
    </AuthCard>
  );
}
