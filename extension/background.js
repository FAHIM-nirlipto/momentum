// MOMENTUM Focus Guard - background service worker (Manifest V3).
//
// Every minute it fetches the user's own config from their MOMENTUM server and turns it into declarativeNetRequest
// redirect rules for the sites on THEIR distraction list that should be blocked right now:
//   ALWAYS       always blocked
//   FOCUS_BLOCK  blocked while a focus session is running (allowed while paused if "allow in breaks")
//   SCHEDULE     blocked while one of the focus schedules is active
//   LIMIT        blocked once today's minutes reach the daily limit (needs opt-in usage tracking)
//   WARN         never blocked; the popup simply lists it
// Active emergency overrides (temporary access with a reason) are respected.
//
// Privacy: no URLs, titles or history are stored or sent. If the user opted in to usage tracking (in the MOMENTUM
// privacy settings), the extension counts seconds on the ACTIVE tab ONLY for sites on the user's list and reports the
// per-day total for that site.
import { api, hostOf, matches, localDate } from "./lib.js";

const RULE_BASE = 1000;
let config = null;
let usage = {}; // { [pattern]: seconds today }
let usageDate = null;
let activeHost = null;
let lastTick = Date.now();
let userIdle = false;

async function refresh() {
  try {
    config = await api("/extension/config");
    await chrome.storage.local.set({ lastConfig: config, lastError: null, lastSync: Date.now() });
    const today = localDate(config.timezone);
    if (usageDate !== today) {
      usageDate = today;
      usage = {};
      for (const u of config.usageToday || []) usage[u.pattern] = u.seconds;
    }
  } catch (e) {
    await chrome.storage.local.set({ lastError: String(e.message || e) });
    if (String(e.message) === "BAD_TOKEN" || String(e.message) === "NOT_CONNECTED") config = null;
  }
  await applyRules();
}

function blockedPatterns() {
  if (!config) return [];
  const now = Date.now();
  const overridden = new Set((config.overrides || []).filter((o) => new Date(o.expiresAt).getTime() > now).map((o) => o.pattern));
  const focusLive = !!config.focus;
  const onBreak = !!config.onBreak;
  return (config.sites || [])
    .filter((s) => !overridden.has(s.pattern))
    .filter((s) => {
      switch (s.rule) {
        case "ALWAYS": return true;
        case "FOCUS_BLOCK": return focusLive && !(onBreak && s.allowInBreaks);
        case "SCHEDULE": return !!config.scheduleActive || (focusLive && !(onBreak && s.allowInBreaks));
        case "LIMIT": return !!s.dailyLimitMinutes && (usage[s.pattern] || 0) >= s.dailyLimitMinutes * 60;
        default: return false;
      }
    })
    .map((s) => s.pattern);
}

async function applyRules() {
  const patterns = blockedPatterns();
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.filter((r) => r.id >= RULE_BASE).map((r) => r.id);
  const addRules = patterns.slice(0, 500).map((p, i) => ({
    id: RULE_BASE + i,
    priority: 1,
    action: { type: "redirect", redirect: { extensionPath: `/blocked.html?site=${encodeURIComponent(p)}` } },
    condition: { requestDomains: [p.replace(/^\*\./, "")], resourceTypes: ["main_frame"] },
  }));
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  await chrome.action.setBadgeText({ text: patterns.length ? String(patterns.length) : "" });
  await chrome.action.setBadgeBackgroundColor({ color: "#1d3b34" });
  await chrome.storage.local.set({ blockedNow: patterns });
}

// ---------------------------------------------------------------- opt-in usage counting (listed sites only)

function listedPattern(host) {
  if (!config || !host) return null;
  const s = (config.sites || []).find((x) => matches(host, x.pattern));
  return s ? s.pattern : null;
}

async function tick() {
  const now = Date.now();
  const elapsed = Math.min(120, Math.round((now - lastTick) / 1000));
  lastTick = now;
  if (!config || !config.usageTracking || userIdle || !activeHost) return;
  const p = listedPattern(activeHost);
  if (!p) return;
  usage[p] = (usage[p] || 0) + elapsed;
}

async function reportUsage() {
  if (!config || !config.usageTracking) return;
  for (const [pattern, seconds] of Object.entries(usage)) {
    try {
      await api("/extension/usage", { method: "POST", body: { date: usageDate, pattern, seconds: Math.min(86400, seconds), blockedAttempts: 0 } });
    } catch (e) { /* retried next minute */ }
  }
}

async function updateActiveHost() {
  await tick();
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    activeHost = tab && tab.url ? hostOf(tab.url) : null;
  } catch (e) {
    activeHost = null;
  }
}

chrome.tabs.onActivated.addListener(updateActiveHost);
chrome.tabs.onUpdated.addListener((_id, info) => { if (info.url) updateActiveHost(); });
chrome.windows.onFocusChanged.addListener(updateActiveHost);
chrome.idle.setDetectionInterval(120);
chrome.idle.onStateChanged.addListener((state) => { tick(); userIdle = state !== "active"; });

chrome.alarms.create("sync", { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== "sync") return;
  await tick();
  await reportUsage();
  await refresh();
});

chrome.runtime.onInstalled.addListener(refresh);
chrome.runtime.onStartup.addListener(refresh);
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === "refresh") {
    refresh().then(() => sendResponse({ ok: true }));
    return true;
  }
  return false;
});
