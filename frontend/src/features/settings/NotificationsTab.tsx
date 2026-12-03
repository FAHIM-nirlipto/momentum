import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BellRing, PauseCircle, PlayCircle } from "lucide-react";
import { ApiError, errorMessage, http } from "@/lib/api";
import type { NotificationPrefs } from "@/lib/types";
import { WEEKDAYS } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Select, Spinner } from "@/components/ui/misc";
import { Note } from "@/components/layout/Shared";
import { Section, TabError, TabSkeleton, TimeInput, ToggleRow } from "./shared";

interface PushConfig {
  enabled: boolean;
  vapidPublicKey: string | null;
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function bufToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return "";
  let s = "";
  new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function PushSection({ prefs, onSubscribed }: { prefs: NotificationPrefs; onSubscribed: (on: boolean) => void }) {
  const cfg = useQuery({ queryKey: ["notifications", "push-config"], queryFn: () => http.get<PushConfig>("/notifications/push-config") });
  const [busy, setBusy] = useState(false);

  const subscribe = async () => {
    if (!cfg.data?.vapidPublicKey) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        toast.error("Notifications are blocked for this site. You can allow them in your browser's site settings.");
        return;
      }
      let reg = await navigator.serviceWorker.getRegistration();
      if (!reg && import.meta.env.PROD) reg = await navigator.serviceWorker.register("/sw.js");
      if (!reg) {
        toast.error("Push needs the installed app's service worker, which only runs in the production build.");
        return;
      }
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(cfg.data.vapidPublicKey) }));
      await http.post("/notifications/push-subscriptions", {
        endpoint: sub.endpoint,
        p256dh: bufToBase64Url(sub.getKey("p256dh")),
        auth: bufToBase64Url(sub.getKey("auth")),
      });
      onSubscribed(true);
      toast.success("Browser notifications are on for this device.");
    } catch (e) {
      toast.error(e instanceof ApiError ? errorMessage(e) : "Your browser couldn't set up push notifications.");
    } finally {
      setBusy(false);
    }
  };

  const unsubscribe = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await http.del("/notifications/push-subscriptions", { endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      onSubscribed(false);
      toast.success("Browser notifications are off for this device.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  let content;
  if (cfg.isLoading) content = <Spinner className="py-2" />;
  else if (cfg.isError) content = <Note>We couldn't check push support right now. In-app notifications still work.</Note>;
  else if (!cfg.data?.enabled || !cfg.data.vapidPublicKey)
    content = <Note>Browser push isn't configured on this server yet, so reminders appear in the bell inside the app only.</Note>;
  else if (!pushSupported()) content = <Note>This browser doesn't support push notifications. Reminders still appear in the app.</Note>;
  else
    content = (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{prefs.browserPush ? "Push is on for at least one of your devices." : "Get reminders even when the app is closed."}</p>
        <div className="flex gap-2">
          {prefs.browserPush && (
            <Button variant="ghost" size="sm" loading={busy} onClick={unsubscribe}>Turn off on this device</Button>
          )}
          <Button variant="outline" size="sm" loading={busy} onClick={subscribe}>
            <BellRing /> {prefs.browserPush ? "Add this device" : "Enable browser push"}
          </Button>
        </div>
      </div>
    );

  return (
    <Section title="Browser push" description="Optional. Only the reminders you turned on above, with the same limits.">
      {content}
    </Section>
  );
}

function PrefsForm({ prefs }: { prefs: NotificationPrefs }) {
  const qc = useQueryClient();
  const [p, setP] = useState<NotificationPrefs>(prefs);
  useEffect(() => setP(prefs), [prefs]);
  const set = <K extends keyof NotificationPrefs>(k: K, v: NotificationPrefs[K]) => setP((prev) => ({ ...prev, [k]: v }));

  const save = useMutation({
    mutationFn: (body: NotificationPrefs) => http.put<NotificationPrefs>("/notifications/preferences", body),
    onSuccess: (saved) => {
      qc.setQueryData(["notifications", "preferences"], saved);
      toast.success("Notification settings saved");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const pause = useMutation({
    mutationFn: (minutes: number) => http.post<NotificationPrefs>("/notifications/pause", { minutes }),
    onSuccess: (saved, minutes) => {
      qc.setQueryData(["notifications", "preferences"], saved);
      setP((prev) => ({ ...prev, remindersPausedUntil: saved.remindersPausedUntil }));
      toast.success(minutes === 0 ? "Reminders resumed" : "Reminders paused");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const f = save.error instanceof ApiError ? save.error.fields : {};
  const dirty = JSON.stringify(p) !== JSON.stringify(prefs);
  const pausedUntil = p.remindersPausedUntil && new Date(p.remindersPausedUntil).getTime() > Date.now() ? new Date(p.remindersPausedUntil) : null;

  return (
    <div className="space-y-6">
      <Section
        title="Take a break from reminders"
        description={
          pausedUntil
            ? `Paused until ${pausedUntil.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.`
            : "Pause every scheduled reminder for a while. Your settings stay as they are."
        }
      >
        <div className="flex flex-wrap gap-2">
          {[
            { m: 60, l: "1 hour" },
            { m: 1440, l: "1 day" },
            { m: 10080, l: "1 week" },
          ].map((o) => (
            <Button key={o.m} variant="outline" size="sm" disabled={pause.isPending} onClick={() => pause.mutate(o.m)}>
              <PauseCircle /> {o.l}
            </Button>
          ))}
          {pausedUntil && (
            <Button variant="accent" size="sm" loading={pause.isPending && pause.variables === 0} onClick={() => pause.mutate(0)}>
              <PlayCircle /> Resume now
            </Button>
          )}
        </div>
      </Section>

      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(p);
        }}
      >
        <Section title="Reminders" description="Turn on only what helps you.">
          <ToggleRow label="Plan your day" description="A nudge to choose today's priorities." checked={p.planReminder} onChange={(v) => set("planReminder", v)}>
            <TimeInput id="planMinute" label="Plan reminder time" value={p.planMinute} onChange={(m) => set("planMinute", m)} />
          </ToggleRow>
          <ToggleRow label="Focus blocks" description="When a focus block you planned is about to start." checked={p.focusReminder} onChange={(v) => set("focusReminder", v)} />
          <ToggleRow label="Habit reminders" description="At the time you chose for each habit (set per habit)." checked={p.habitReminder} onChange={(v) => set("habitReminder", v)} />
          <ToggleRow label="Learning" description="A reminder for your learning path." checked={p.learningReminder} onChange={(v) => set("learningReminder", v)}>
            <TimeInput id="learningMinute" label="Learning reminder time" value={p.learningMinute} onChange={(m) => set("learningMinute", m)} />
          </ToggleRow>
          <ToggleRow label="Evening review" description="Three minutes to close the day and draft tomorrow." checked={p.reviewReminder} onChange={(v) => set("reviewReminder", v)}>
            <TimeInput id="reviewMinute" label="Evening review time" value={p.reviewMinute} onChange={(m) => set("reviewMinute", m)} />
          </ToggleRow>
          <ToggleRow label="Weekly review" description="Look back at the week and choose next week's focus." checked={p.weeklyReminder} onChange={(v) => set("weeklyReminder", v)}>
            <div className="flex flex-wrap gap-2">
              <Select aria-label="Weekly review day" className="w-40" value={p.weeklyDay} onChange={(e) => set("weeklyDay", Number(e.target.value))}>
                {WEEKDAYS.map((d, i) => (
                  <option key={d} value={i + 1}>{d}</option>
                ))}
              </Select>
              <TimeInput id="weeklyMinute" label="Weekly review time" value={p.weeklyMinute} onChange={(m) => set("weeklyMinute", m)} />
            </div>
          </ToggleRow>
          <ToggleRow label="Hourly check-in" description="A light prompt each working hour to note what you did. Off by default." checked={p.hourlyCheckin} onChange={(v) => set("hourlyCheckin", v)} />
        </Section>

        <Section title="Limits">
          <div className="space-y-4">
            <Field label="Maximum reminders per day" htmlFor="maxPerDay" error={f.maxPerDay} hint="0-30. 0 means none at all.">
              <Input id="maxPerDay" type="number" inputMode="numeric" min={0} max={30} className="w-28" value={p.maxPerDay}
                onChange={(e) => set("maxPerDay", Number(e.target.value))} aria-invalid={!!f.maxPerDay} />
            </Field>
            <ToggleRow label="Quiet hours" description="No reminders during this window." checked={p.quietEnabled} onChange={(v) => set("quietEnabled", v)}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted">From</span>
                <TimeInput id="quietStart" label="Quiet hours start" value={p.quietStartMinute} onChange={(m) => set("quietStartMinute", m)} />
                <span className="text-muted">to</span>
                <TimeInput id="quietEnd" label="Quiet hours end" value={p.quietEndMinute} onChange={(m) => set("quietEndMinute", m)} />
              </div>
            </ToggleRow>
          </div>
          <Note className="mt-4">
            Reminders are never sent during a focus session, during quiet hours, or beyond your daily cap. We don't send
            engagement notifications - nothing designed just to bring you back.
          </Note>
        </Section>

        <div className="sticky bottom-20 z-10 flex items-center justify-end gap-2 rounded-2xl border border-border bg-surface/95 p-3 backdrop-blur lg:bottom-4">
          <Note className="mr-auto">{dirty ? "You have unsaved changes." : "All changes saved."}</Note>
          <Button type="button" variant="ghost" disabled={!dirty || save.isPending} onClick={() => setP(prefs)}>Reset</Button>
          <Button type="submit" variant="accent" loading={save.isPending} disabled={!dirty}>Save</Button>
        </div>
      </form>

      <PushSection
        prefs={p}
        onSubscribed={(on) => {
          // keep the server's browserPush flag in sync (this also saves any edits made above)
          http.put<NotificationPrefs>("/notifications/preferences", { ...p, browserPush: on })
            .then((saved) => qc.setQueryData(["notifications", "preferences"], saved))
            .catch((e) => toast.error(errorMessage(e)));
        }}
      />
    </div>
  );
}

export function NotificationsTab() {
  const q = useQuery({ queryKey: ["notifications", "preferences"], queryFn: () => http.get<NotificationPrefs>("/notifications/preferences") });
  if (q.isLoading) return <TabSkeleton />;
  if (q.isError || !q.data) return <TabError error={q.error} onRetry={() => q.refetch()} />;
  return <PrefsForm prefs={q.data} />;
}
