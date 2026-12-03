import { useState } from "react";
import { Coffee } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNow } from "@/lib/hooks";
import { hms, duration } from "@/lib/format";

/**
 * Break reminder after a focus session. The break timer is purely a client-side display (nothing is saved):
 * remaining = breakSeconds - (now - startedAt), never a decrementing counter.
 */
export function BreakTimer({ breakSeconds }: { breakSeconds: number }) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const now = useNow(1000);
  if (breakSeconds <= 0) return null;
  const remaining = startedAt == null ? breakSeconds : breakSeconds - (now - startedAt) / 1000;
  const over = startedAt != null && remaining <= 0;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-accent-soft p-4 text-left">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-accent-strong">
        <Coffee className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {startedAt == null ? `Time for a ${duration(breakSeconds)} break` : over ? "Break's over - welcome back" : "On a break"}
        </p>
        <p className="text-xs text-muted">
          {startedAt == null
            ? "Stand up, look away from the screen, drink some water."
            : over
              ? "Ready for the next session whenever you are."
              : "Nothing to do. Just rest."}
        </p>
      </div>
      {startedAt == null ? (
        <Button size="sm" variant="outline" onClick={() => setStartedAt(Date.now())}>
          Start break timer
        </Button>
      ) : (
        <div className="flex items-center gap-2">
          <span className="font-display text-2xl tabular" aria-live="polite">
            {hms(Math.max(0, remaining))}
          </span>
          <Button size="sm" variant="ghost" onClick={() => setStartedAt(null)}>
            Reset
          </Button>
        </div>
      )}
    </div>
  );
}
