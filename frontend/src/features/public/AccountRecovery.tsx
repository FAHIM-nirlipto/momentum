import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/misc";
import { AuthCard, PASSWORD_HINT } from "./AuthCard";

const back = <Link to="/login" className="font-semibold text-accent-strong underline">Back to sign in</Link>;

function Forgot() {
  const [email, setEmail] = useState("");
  const send = useMutation({
    mutationFn: () => api<void>("/auth/forgot-password", { method: "POST", body: { email }, anonymous: true }),
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (send.isSuccess) {
    return (
      <AuthCard title="Check your email" footer={back}>
        <p className="flex gap-2 text-sm text-muted">
          <MailCheck className="size-5 shrink-0 text-accent-strong" />
          If an account exists for {email}, we have sent a link to reset the password. It is valid for a limited time.
        </p>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Reset your password" subtitle="Enter your account email and we'll send you a reset link." footer={back}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </Field>
        <Button type="submit" variant="accent" className="w-full" loading={send.isPending}>Send reset link</Button>
      </form>
    </AuthCard>
  );
}

function Reset({ token }: { token: string }) {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const reset = useMutation({
    mutationFn: () => api<void>("/auth/reset-password", { method: "POST", body: { token, password }, anonymous: true }),
    onSuccess: () => {
      toast.success("Password updated. Please sign in.");
      navigate("/login", { replace: true });
    },
    onError: (e) => toast.error(errorMessage(e, "This link is invalid or has expired.")),
  });
  if (!token) {
    return <AuthCard title="Link incomplete" subtitle="This reset link has no token. Please request a new one." footer={<Link to="/forgot-password" className="underline">Request a new link</Link>}>{null}</AuthCard>;
  }
  const mismatch = confirm.length > 0 && confirm !== password;
  return (
    <AuthCard title="Choose a new password" footer={back}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!mismatch) reset.mutate(); }}>
        <Field label="New password" htmlFor="password" hint={PASSWORD_HINT}>
          <Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required />
        </Field>
        <Field label="Repeat password" htmlFor="confirm" error={mismatch ? "does not match" : undefined}>
          <Input id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        </Field>
        <Button type="submit" variant="accent" className="w-full" loading={reset.isPending} disabled={mismatch}>Update password</Button>
      </form>
    </AuthCard>
  );
}

function Verify({ token }: { token: string }) {
  const started = useRef(false);
  const verify = useMutation({ mutationFn: () => api<void>("/auth/verify-email", { method: "POST", body: { token }, anonymous: true }) });
  useEffect(() => {
    if (token && !started.current) {
      started.current = true;
      verify.mutate();
    }
  }, [token, verify]);
  return (
    <AuthCard title="Email verification" footer={<Link to="/today" className="underline">Continue to MOMENTUM</Link>}>
      {!token && <p className="text-sm text-muted">This verification link has no token.</p>}
      {verify.isPending && <Spinner />}
      {verify.isSuccess && (
        <p className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="size-5" /> Your email is verified. Thank you.</p>
      )}
      {verify.isError && <p className="text-sm text-danger">{errorMessage(verify.error, "This link is invalid or has expired.")}</p>}
    </AuthCard>
  );
}

/** /forgot-password, /reset-password?token= and /verify-email?token= */
export default function AccountRecovery() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  if (pathname.startsWith("/reset-password")) return <Reset token={token} />;
  if (pathname.startsWith("/verify-email")) return <Verify token={token} />;
  return <Forgot />;
}
