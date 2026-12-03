import { create } from "zustand";
import type { AuthResponse, Me } from "@/lib/types";

type Status = "loading" | "authenticated" | "anonymous";

/**
 * A non-secret hint that this browser has signed in before, so a first-time visitor doesn't trigger a refresh
 * request that is certain to fail. The real credential stays in the HttpOnly cookie.
 */
const HINT_KEY = "momentum.hasSession";

export function hasSessionHint(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === "1";
  } catch {
    return true; // storage blocked: just try the refresh
  }
}

function setSessionHint(on: boolean) {
  try {
    if (on) localStorage.setItem(HINT_KEY, "1");
    else localStorage.removeItem(HINT_KEY);
  } catch {
    /* ignore */
  }
}

interface AuthState {
  status: Status;
  user: Me | null;
  /** Kept in memory only. The refresh token lives in an HttpOnly cookie the page can't read. */
  accessToken: string | null;
  accessExpiresAt: number;
  setSession: (res: AuthResponse) => void;
  setUser: (me: Me) => void;
  /** keepHint: the refresh failed for a network reason (offline, aborted by navigation) - not a real sign-out. */
  clear: (keepHint?: boolean) => void;
}

export const useAuth = create<AuthState>((set) => ({
  status: "loading",
  user: null,
  accessToken: null,
  accessExpiresAt: 0,
  setSession: (res) => {
    setSessionHint(true);
    set({
      status: "authenticated",
      user: res.user,
      accessToken: res.accessToken,
      // refresh a little early to avoid racing the expiry
      accessExpiresAt: Date.now() + Math.max(10, res.expiresIn - 30) * 1000,
    });
  },
  setUser: (me) => set({ user: me }),
  clear: (keepHint) => {
    if (!keepHint) setSessionHint(false);
    set({ status: "anonymous", user: null, accessToken: null, accessExpiresAt: 0 });
  },
}));
