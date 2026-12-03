import { useAuth } from "@/stores/auth";
import type { ApiErrorBody, AuthResponse } from "./types";

export class ApiError extends Error {
  status: number;
  code: string;
  fields: Record<string, string>;

  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** Human-friendly message for any thrown error (field errors are joined in when present). */
export function errorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (err instanceof ApiError) {
    if (err.status === 0) return "Can't reach the server. Check your connection.";
    if (err.status === 429) return "Too many attempts. Please wait a minute and try again.";
    if (err.status >= 500) return fallback;
    const fields = Object.entries(err.fields);
    if (fields.length > 0) return fields.map(([k, v]) => `${humanize(k)} ${v}`).join(". ");
    return err.message || fallback;
  }
  return fallback;
}

function humanize(field: string) {
  const s = field.replace(/([A-Z])/g, " $1").replace(/\..*$/, "").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

type Query = Record<string, string | number | boolean | null | undefined>;

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
  /** Skip the Authorization header and refresh logic (auth endpoints). */
  anonymous?: boolean;
  /** Let the request outlive the page (flushing state on pagehide; sendBeacon can't send the bearer header). */
  keepalive?: boolean;
}

export function apiUrl(path: string, query?: Query) {
  const base = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";
  const url = `${base}/api/v1${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function parseError(res: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON error */
  }
  return new ApiError(
    res.status,
    body.error?.code ?? "HTTP_" + res.status,
    body.error?.message ?? res.statusText ?? "Request failed",
    body.error?.fields ?? {},
  );
}

// ---- session refresh (single flight). The refresh token is an HttpOnly cookie scoped to /api/v1/auth. ----

let refreshing: Promise<boolean> | null = null;

/** True when the last refresh failed because the request never completed (offline / page unloading). */
export let lastRefreshWasNetworkError = false;

export function refreshSession(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    lastRefreshWasNetworkError = false;
    try {
      const res = await fetch(apiUrl("/auth/refresh"), { method: "POST", credentials: "include" });
      if (!res.ok) {
        if (res.status === 400 || res.status === 401 || res.status === 403) useAuth.getState().clear();
        return false;
      }
      useAuth.getState().setSession(((await res.json()) as { data: AuthResponse }).data);
      return true;
    } catch {
      lastRefreshWasNetworkError = true;
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function validAccessToken(): Promise<string | null> {
  const { accessToken, accessExpiresAt } = useAuth.getState();
  if (accessToken && Date.now() < accessExpiresAt) return accessToken;
  await refreshSession();
  return useAuth.getState().accessToken;
}

/** Calls the API and unwraps the {@code { data }} envelope. */
export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const doFetch = async (token: string | null) => {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    if (token && !opts.anonymous) headers.Authorization = `Bearer ${token}`;
    try {
      return await fetch(apiUrl(path, opts.query), {
        method: opts.method ?? "GET",
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: opts.signal,
        keepalive: opts.keepalive,
        credentials: path.startsWith("/auth/") ? "include" : "same-origin",
      });
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      throw new ApiError(0, "NETWORK", "Network error");
    }
  };

  let res = await doFetch(opts.anonymous ? null : await validAccessToken());
  if (res.status === 401 && !opts.anonymous) {
    if (await refreshSession()) res = await doFetch(useAuth.getState().accessToken);
    if (res.status === 401) useAuth.getState().clear();
  }
  if (!res.ok) throw await parseError(res);
  if (res.status === 204 || res.status === 202) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  const parsed = JSON.parse(text);
  return (parsed && typeof parsed === "object" && "data" in parsed ? parsed.data : parsed) as T;
}

/** Multipart upload. */
export async function upload<T>(path: string, form: FormData): Promise<T> {
  const token = await validAccessToken();
  const res = await fetch(apiUrl(path), { method: "POST", body: form, headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw await parseError(res);
  return ((await res.json()) as { data: T }).data;
}

/** Fetches a private file (e.g. the data export) as an object URL, with the bearer token. */
export async function fileUrl(path: string): Promise<string> {
  const token = await validAccessToken();
  const res = await fetch(apiUrl(path), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw await parseError(res);
  return URL.createObjectURL(await res.blob());
}

export const http = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => api<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown, keepalive?: boolean) => api<T>(path, { method: "POST", body, keepalive }),
  put: <T>(path: string, body?: unknown) => api<T>(path, { method: "PUT", body }),
  del: <T>(path: string, query?: Query) => api<T>(path, { method: "DELETE", query }),
  patch: <T>(path: string, body?: unknown) => api<T>(path, { method: "PATCH", body }),
};
