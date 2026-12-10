import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError, errorMessage, http } from "@/lib/api";
import type { Settings } from "@/lib/types";
import { minutes as fmtMinutes } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Segmented, Select } from "@/components/ui/misc";
import { applyTheme } from "@/components/layout/AppShell";
import { Note } from "@/components/layout/Shared";
import { refreshMe, Section, TabError, TabSkeleton, TimeInput, ToggleRow, useSettingsQuery } from "./shared";

const STYLE_EXAMPLES: Record<Settings["coachingStyle"], string> = {
  GENTLE: "\"You showed up twice this week - that counts. Want to try a short session tomorrow?\"",
  DIRECT: "\"The report is still open. Block 25 minutes at 9:00 and start.\"",
  ANALYTICAL: "\"Your sessions finish more often before noon. Consider moving deep work earlier.\"",
};

function timeZones(current: string): string[] {
  let zones: string[] = [];
  try {
    const intl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] };
    zones = intl.supportedValuesOf ? intl.supportedValuesOf("timeZone") : [];
  } catch {
    zones = [];
  }
  if (!zones.includes(current)) zones = [current, ...zones];
  if (!zones.includes("UTC")) zones = [...zones, "UTC"];
  return zones;
}

function PreferencesForm({ settings }: { settings: Settings }) {
  const qc = useQueryClient();
  const [s, setS] = useState<Settings>(settings);
  useEffect(() => setS(settings), [settings]);
  const zones = useMemo(() => timeZones(settings.timezone), [settings.timezone]);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((prev) => ({ ...prev, [k]: v }));

  const save = useMutation({
    mutationFn: (body: Settings) => http.put<Settings>("/users/me/settings", body),
    onSuccess: async (saved) => {
      qc.setQueryData(["settings"], saved);
      applyTheme(saved.theme);
      toast.success("Preferences saved");
      await refreshMe();
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const f = save.error instanceof ApiError ? save.error.fields : {};
  const dirty = JSON.stringify(s) !== JSON.stringify(settings);

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(s);
      }}
    >
      <Section title="Appearance">
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-sm font-medium">Theme</p>
            <Segmented
              label="Theme"
              value={s.theme}
              onChange={(v) => {
                set("theme", v);
                applyTheme(v);
              }}
              options={[
                { value: "system", label: "System" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
            {f.theme && <p role="alert" className="text-[13px] text-danger">{f.theme}</p>}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Today screen</p>
            <Segmented
              label="Dashboard mode"
              value={s.dashboardMode}
              onChange={(v) => set("dashboardMode", v)}
              options={[
                { value: "SIMPLE", label: "Simple" },
                { value: "ADVANCED", label: "Advanced" },
              ]}
            />
            <p className="text-sm text-muted">
              {s.dashboardMode === "SIMPLE" ? "Just today's priorities, focus and habits." : "Adds time, learning, goals and weekly numbers."}
            </p>
          </div>
          <ToggleRow
            label="Growth garden and achievements"
            description="Gentle XP, levels and a garden that grows with consistency. Turn off if you prefer no game elements."
            checked={s.gamificationEnabled}
            onChange={(v) => set("gamificationEnabled", v)}
          />
        </div>
      </Section>

      <Section title="Coaching style">
        <Segmented
          label="Coaching style"
          value={s.coachingStyle}
          onChange={(v) => set("coachingStyle", v)}
          options={[
            { value: "GENTLE", label: "Gentle" },
            { value: "DIRECT", label: "Direct" },
            { value: "ANALYTICAL", label: "Analytical" },
          ]}
        />
        <p className="mt-2 text-sm italic text-muted">For example: {STYLE_EXAMPLES[s.coachingStyle]}</p>
      </Section>

      <Section title="Your day" description="Used to place reminders, suggest focus blocks and draw your planner.">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Wake up" htmlFor="wake" error={f.wakeMinute}>
            <TimeInput id="wake" className="w-full" value={s.wakeMinute} onChange={(m) => set("wakeMinute", m)} />
          </Field>
          <Field label="Sleep" htmlFor="sleep" error={f.sleepMinute}>
            <TimeInput id="sleep" className="w-full" value={s.sleepMinute} onChange={(m) => set("sleepMinute", m)} />
          </Field>
          <Field label="Work or study starts" htmlFor="workStart" error={f.workStartMinute}>
            <TimeInput id="workStart" className="w-full" value={s.workStartMinute} onChange={(m) => set("workStartMinute", m)} />
          </Field>
          <Field label="Work or study ends" htmlFor="workEnd" error={f.workEndMinute}>
            <TimeInput id="workEnd" className="w-full" value={s.workEndMinute} onChange={(m) => set("workEndMinute", m)} />
          </Field>
          <Field label="Time zone" htmlFor="timezone" error={f.timezone} className="sm:col-span-2">
            <Select id="timezone" value={s.timezone} onChange={(e) => set("timezone", e.target.value)}>
              {zones.map((z) => (
                <option key={z} value={z}>{z.replace(/_/g, " ")}</option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="mt-5">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="growth" className="text-sm font-medium">Daily time for growth</label>
            <span className="font-display text-lg font-semibold tabular">{fmtMinutes(s.dailyGrowthMinutes)}</span>
          </div>
          <input
            id="growth"
            type="range"
            min={0}
            max={240}
            step={5}
            value={Math.min(240, s.dailyGrowthMinutes)}
            onChange={(e) => set("dailyGrowthMinutes", Number(e.target.value))}
            aria-valuetext={fmtMinutes(s.dailyGrowthMinutes)}
            className="mt-2 w-full cursor-pointer accent-[var(--accent)]"
          />
          {f.dailyGrowthMinutes && <p role="alert" className="text-[13px] text-danger">{f.dailyGrowthMinutes}</p>}
        </div>
      </Section>

      <Section title="Focus sessions">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Default focus (min)" htmlFor="focusMin" error={f.defaultFocusMinutes} hint="5-240">
            <Input id="focusMin" type="number" inputMode="numeric" min={5} max={240} value={s.defaultFocusMinutes}
              onChange={(e) => set("defaultFocusMinutes", Number(e.target.value))} aria-invalid={!!f.defaultFocusMinutes} />
          </Field>
          <Field label="Default break (min)" htmlFor="breakMin" error={f.defaultBreakMinutes} hint="0-60">
            <Input id="breakMin" type="number" inputMode="numeric" min={0} max={60} value={s.defaultBreakMinutes}
              onChange={(e) => set("defaultBreakMinutes", Number(e.target.value))} aria-invalid={!!f.defaultBreakMinutes} />
          </Field>
          <Field label="Focus sound" htmlFor="sound" error={f.focusSound}>
            <Select id="sound" value={s.focusSound} onChange={(e) => set("focusSound", e.target.value as Settings["focusSound"])}>
              <option value="NONE">None</option>
              <option value="RAIN">Rain</option>
              <option value="BROWN">Brown noise</option>
              <option value="WHITE">White noise</option>
            </Select>
          </Field>
        </div>
      </Section>

      <div className="sticky bottom-20 z-10 flex items-center justify-end gap-2 rounded-2xl border border-border bg-surface/95 p-3 backdrop-blur lg:bottom-4">
        <Note className="mr-auto">{dirty ? "You have unsaved changes." : "All changes saved."}</Note>
        <Button
          type="button"
          variant="ghost"
          disabled={!dirty || save.isPending}
          onClick={() => {
            setS(settings);
            applyTheme(settings.theme);
          }}
        >
          Reset
        </Button>
        <Button type="submit" variant="accent" loading={save.isPending} disabled={!dirty}>Save</Button>
      </div>
    </form>
  );
}

export function PreferencesTab() {
  const q = useSettingsQuery();
  if (q.isLoading) return <TabSkeleton />;
  if (q.isError || !q.data) return <TabError error={q.error} onRetry={() => q.refetch()} />;
  return <PreferencesForm settings={q.data} />;
}
