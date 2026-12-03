// Shared helpers for the MOMENTUM extension (background, popup and blocked page).
// The extension only ever talks to the user's own MOMENTUM server, with a personal extension token that can reach
// nothing but the /api/v1/extension/* endpoints.

export async function settings() {
  const s = await chrome.storage.local.get(["serverUrl", "token"]);
  return { serverUrl: (s.serverUrl || "http://localhost:8096").replace(/\/$/, ""), token: s.token || "" };
}

export async function api(path, { method = "GET", body } = {}) {
  const { serverUrl, token } = await settings();
  if (!token) throw new Error("NOT_CONNECTED");
  const res = await fetch(`${serverUrl}/api/v1${path}`, {
    method,
    headers: { "X-Momentum-Token": token, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) throw new Error("BAD_TOKEN");
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const j = await res.json();
      msg = j?.error?.message || msg;
      if (j?.error?.fields) msg += " " + Object.values(j.error.fields).join(" ");
    } catch (e) { /* not json */ }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  const j = await res.json();
  return j?.data ?? j;
}

/** "https://www.youtube.com/watch?v=1" -> "youtube.com". */
export function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch (e) {
    return null;
  }
}

/** True when host equals pattern or is a subdomain of it ("*.example.com" patterns are treated the same). */
export function matches(host, pattern) {
  const p = pattern.replace(/^\*\./, "");
  return host === p || host.endsWith("." + p);
}

/** The user's local date (YYYY-MM-DD) in their MOMENTUM time zone, used to reset daily usage counters. */
export function localDate(tz) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
