import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Eraser, ShieldCheck, Trash2 } from "lucide-react";
import { ApiError, errorMessage, fileUrl, http } from "@/lib/api";
import type { Settings } from "@/lib/types";
import { useAuth } from "@/stores/auth";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/misc";
import { Note } from "@/components/layout/Shared";
import { refreshMe, Section, TabError, TabSkeleton, ToggleRow, useSettingsQuery } from "./shared";

type PrivacyKeys = "trackDistractions" | "extensionUsageTracking" | "aiEnabled" | "aiHistoryEnabled" | "aiRetentionDays";

function PasswordConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  path,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  path: string;
  onDone: () => void;
}) {
  const [password, setPassword] = useState("");
  const run = useMutation({
    mutationFn: () => http.post<void>(path, { password }),
    onSuccess: () => {
      setPassword("");
      onDone();
    },
    onError: (e) => {
      if (!(e instanceof ApiError && e.fields.password)) toast.error(errorMessage(e));
    },
  });
  const fieldError = run.error instanceof ApiError ? run.error.fields.password : undefined;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setPassword("");
          run.reset();
        }
        onOpenChange(o);
      }}
    >
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run.mutate();
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="px-5 py-3">
            <Field label="Your password" htmlFor={`${path}-pw`} error={fieldError ? `Password ${fieldError}` : undefined}>
              <Input id={`${path}-pw`} type="password" autoComplete="current-password" required autoFocus value={password}
                onChange={(e) => setPassword(e.target.value)} aria-invalid={!!fieldError} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 px-5 pb-5 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={run.isPending} disabled={!password}>{confirmLabel}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PrivacyForm({ settings }: { settings: Settings }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const clear = useAuth((s) => s.clear);
  const pick = (s: Settings) => ({
    trackDistractions: s.trackDistractions,
    extensionUsageTracking: s.extensionUsageTracking,
    aiEnabled: s.aiEnabled,
    aiHistoryEnabled: s.aiHistoryEnabled,
    aiRetentionDays: s.aiRetentionDays,
  });
  const [p, setP] = useState<Pick<Settings, PrivacyKeys>>(pick(settings));
  useEffect(() => setP(pick(settings)), [settings]);
  const set = <K extends PrivacyKeys>(k: K, v: Settings[K]) => setP((prev) => ({ ...prev, [k]: v }));
  const [dialog, setDialog] = useState<"erase" | "delete" | null>(null);
  const [exporting, setExporting] = useState(false);

  const save = useMutation({
    mutationFn: () => http.put<Settings>("/users/me/settings", { ...settings, ...p }),
    onSuccess: async (saved) => {
      qc.setQueryData(["settings"], saved);
      qc.invalidateQueries({ queryKey: ["coach"] });
      toast.success("Privacy settings saved");
      await refreshMe();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const f = save.error instanceof ApiError ? save.error.fields : {};
  const dirty = JSON.stringify(p) !== JSON.stringify(pick(settings));

  const exportData = async () => {
    setExporting(true);
    try {
      const url = await fileUrl("/users/me/export");
      const a = document.createElement("a");
      a.href = url;
      a.download = "momentum-export.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success("Your export is downloading.");
    } catch (e) {
      toast.error(errorMessage(e, "We couldn't prepare your export. Please try again."));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-3xl bg-accent-soft p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-accent-strong" aria-hidden />
        <div className="text-sm">
          <p className="font-semibold">We never sell or advertise with your data.</p>
          <p className="mt-1 text-muted">
            Everything you record is private by default and used only to show your own insights and coach suggestions.
            Groups see only what you choose to share there.
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
        className="space-y-6"
      >
        <Section title="What we record">
          <ToggleRow
            label="Distraction log"
            description="Distractions you log during focus (category, time, minutes lost). Used for your focus and distraction insights."
            checked={p.trackDistractions}
            onChange={(v) => set("trackDistractions", v)}
          />
          <ToggleRow
            label="Browser extension usage"
            description="Minutes the optional extension sees on sites from your distraction list, and blocked attempts. Never your full browsing history."
            checked={p.extensionUsageTracking}
            onChange={(v) => set("extensionUsageTracking", v)}
          />
        </Section>

        <Section title="Coach and AI" description="The coach always works with built-in rules. AI is optional.">
          <ToggleRow
            label="Allow the AI coach"
            description="When an AI model is available on your plan, a short summary of your recent activity is sent to it to answer you. Off = rules-based coach only."
            checked={p.aiEnabled}
            onChange={(v) => set("aiEnabled", v)}
          />
          <ToggleRow
            label="Keep coach conversation history"
            description="Save your chats so you can come back to them. Off = conversations are not stored."
            checked={p.aiHistoryEnabled}
            onChange={(v) => set("aiHistoryEnabled", v)}
          >
            <Field label="Keep conversations for" htmlFor="retention" error={f.aiRetentionDays}>
              <Select id="retention" className="sm:w-60" value={p.aiRetentionDays} onChange={(e) => set("aiRetentionDays", Number(e.target.value))}>
                {[...new Set([30, 90, 180, 365, 0, p.aiRetentionDays])].map((d) => (
                  <option key={d} value={d}>{d === 0 ? "Until I delete them" : `${d} days`}</option>
                ))}
              </Select>
            </Field>
          </ToggleRow>
        </Section>

        <div className="flex items-center justify-end gap-2">
          <Note className="mr-auto">{dirty ? "You have unsaved changes." : ""}</Note>
          <Button type="button" variant="ghost" disabled={!dirty || save.isPending} onClick={() => setP(pick(settings))}>Reset</Button>
          <Button type="submit" variant="accent" loading={save.isPending} disabled={!dirty}>Save privacy settings</Button>
        </div>
      </form>

      <Section title="Your data" description="It's yours. Take it with you or remove it at any time.">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">Export my data</p>
              <p className="text-sm text-muted">Everything in one JSON file: goals, plans, focus, habits, time, learning, journal and settings.</p>
            </div>
            <Button variant="outline" size="sm" loading={exporting} onClick={exportData}>
              <Download /> Export
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div className="min-w-0">
              <p className="text-sm font-medium">Erase my records</p>
              <p className="text-sm text-muted">Deletes your recorded activity but keeps your account so you can start fresh.</p>
            </div>
            <Button variant="outline" size="sm" className="text-danger" onClick={() => setDialog("erase")}>
              <Eraser /> Erase records
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div className="min-w-0">
              <p className="text-sm font-medium">Delete account</p>
              <p className="text-sm text-muted">Permanently deletes your account and everything in it. This can't be undone.</p>
            </div>
            <Button variant="danger" size="sm" onClick={() => setDialog("delete")}>
              <Trash2 /> Delete account
            </Button>
          </div>
        </div>
      </Section>

      <PasswordConfirmDialog
        open={dialog === "erase"}
        onOpenChange={(o) => setDialog(o ? "erase" : null)}
        title="Erase all your records?"
        description="Your goals, plans, focus sessions, habits, time entries, learning, journal and coach history will be deleted. Your account and sign-in stay. Consider exporting first."
        confirmLabel="Erase records"
        path="/users/me/erase-records"
        onDone={() => {
          setDialog(null);
          qc.invalidateQueries();
          toast.success("Your records have been erased. A fresh start.");
        }}
      />
      <PasswordConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(o) => setDialog(o ? "delete" : null)}
        title="Delete your account?"
        description="This permanently deletes your account and all of your data. It can't be undone. Consider exporting first."
        confirmLabel="Delete forever"
        path="/users/me/delete-account"
        onDone={() => {
          setDialog(null);
          clear();
          qc.clear();
          toast.success("Your account has been deleted. Take care.");
          navigate("/", { replace: true });
        }}
      />
    </div>
  );
}

export function PrivacyTab() {
  const q = useSettingsQuery();
  if (q.isLoading) return <TabSkeleton />;
  if (q.isError || !q.data) return <TabError error={q.error} onRetry={() => q.refetch()} />;
  return <PrivacyForm settings={q.data} />;
}
