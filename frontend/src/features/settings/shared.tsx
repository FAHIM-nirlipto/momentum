import { useId, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { http } from "@/lib/api";
import type { Me, Settings } from "@/lib/types";
import { minuteToTime, timeToMinute } from "@/lib/format";
import { useAuth } from "@/stores/auth";
import { Input } from "@/components/ui/input";
import { Card, ErrorState, Skeleton, Switch } from "@/components/ui/misc";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

export function useSettingsQuery() {
  return useQuery({ queryKey: ["settings"], queryFn: () => http.get<Settings>("/users/me/settings") });
}

/** Re-reads the signed-in user (settings, onboarding, verification) into the auth store. */
export async function refreshMe() {
  try {
    const me = await http.get<Me>("/auth/me");
    useAuth.getState().setUser(me);
  } catch {
    /* the saved value is already on the server; the store refreshes on next sign-in */
  }
}

export function Section({ title, description, children, className, action }: { title: string; description?: ReactNode; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <Card className={cn("p-5 sm:p-6", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

/** A labelled switch row; `children` shows extra controls (e.g. a time) while it's on. */
export function ToggleRow({
  label,
  description,
  checked,
  onChange,
  children,
  disabled,
}: {
  label: string;
  description?: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  children?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="border-b border-border py-4 first:pt-0 last:border-0 last:pb-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <label htmlFor={id} className="cursor-pointer text-sm font-medium">{label}</label>
          {description && <p id={`${id}-desc`} className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} aria-describedby={description ? `${id}-desc` : undefined} />
      </div>
      {checked && children && <div className="mt-3">{children}</div>}
    </div>
  );
}

export function TimeInput({ id, value, onChange, label, className }: { id: string; value: number; onChange: (m: number) => void; label?: string; className?: string }) {
  return (
    <Input
      id={id}
      type="time"
      aria-label={label}
      value={minuteToTime(value)}
      onChange={(e) => e.target.value && onChange(timeToMinute(e.target.value))}
      className={cn("w-36", className)}
    />
  );
}

export function TabSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-40 rounded-3xl" />
      <Skeleton className="h-56 rounded-3xl" />
    </div>
  );
}

export function TabError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Card>
      <ErrorState message={errorMessage(error, "We couldn't load your settings.")} onRetry={onRetry} />
    </Card>
  );
}
