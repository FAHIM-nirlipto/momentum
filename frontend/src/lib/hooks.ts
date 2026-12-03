import { useEffect, useState } from "react";
import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage } from "./api";

/** Re-renders every {@code intervalMs} with Date.now(). Used for timers - the value is display only. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    const onVisible = () => setNow(Date.now());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [intervalMs]);
  return now;
}

/**
 * A mutation that shows a toast on error (and optionally on success) and invalidates the given query keys.
 * Business rules live on the server; the UI only sends intent and shows the result.
 */
export function useAction<TVars = void, TData = unknown>(
  fn: (vars: TVars) => Promise<TData>,
  opts: { invalidate?: QueryKey[]; success?: string | ((d: TData) => string | undefined); onSuccess?: (d: TData, v: TVars) => void } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (d, v) => {
      opts.invalidate?.forEach((k) => qc.invalidateQueries({ queryKey: k }));
      const msg = typeof opts.success === "function" ? opts.success(d) : opts.success;
      if (msg) toast.success(msg);
      opts.onSuccess?.(d, v);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}
