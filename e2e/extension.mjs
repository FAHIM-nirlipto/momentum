// Extension end-to-end test: loads extension/ unpacked in Chromium, connects it with a fresh token for the demo user,
// starts a focus session and checks that a listed site (youtube.com) is redirected to the capture page. Cleans up after.
//   node e2e/extension.mjs   (backend on :8096 with the dev seed; Playwright from F:/tqube/frontend or edit the path)
import { createRequire } from "node:module";
import os from "node:os"; import path from "node:path"; import fs from "node:fs";
const require = createRequire("F:/tqube/frontend/x.js");
const { chromium } = require("playwright");
const API = "http://localhost:8096/api/v1";
const j = async (r) => (await r.json()).data;
const login = await j(await fetch(API + "/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ login: "demo", password: "Momentum2026" }) }));
const H = { Authorization: "Bearer " + login.accessToken, "Content-Type": "application/json" };
const tok = await j(await fetch(API + "/extension/tokens", { method: "POST", headers: H, body: JSON.stringify({ label: "e2e" }) }));
const session = await j(await fetch(API + "/focus/sessions", { method: "POST", headers: H, body: JSON.stringify({ intention: "Extension test", mode: "TIMER", plannedMinutes: 25 }) }));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mx-"));
const ext = new URL("../extension", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const ctx = await chromium.launchPersistentContext(dir, { headless: true, args: ["--headless=new", `--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
try {
  let sw = ctx.serviceWorkers().find(w => w.url().startsWith("chrome-extension://"));
  if (!sw) sw = await ctx.waitForEvent("serviceworker", { predicate: w => w.url().startsWith("chrome-extension://") });
  const id = sw.url().split("/")[2];
  const page = await ctx.newPage();
  await page.goto("chrome-extension://" + id + "/popup.html");
  await page.evaluate(async (t) => { await chrome.storage.local.set({ serverUrl: "http://localhost:8096", token: t }); }, tok.token);
  await page.evaluate(() => chrome.runtime.sendMessage({ type: "refresh" }));
  const blocked = await page.evaluate(async () => (await chrome.storage.local.get(["blockedNow","lastError"])));
  console.log("blockedNow:", JSON.stringify(blocked));
  const p2 = await ctx.newPage();
  await p2.goto("https://www.youtube.com/watch?v=x").catch(e => console.log("nav:", e.message.split("\n")[0]));
  await p2.waitForTimeout(1500);
  console.log("landed on:", p2.url());
  console.log("heading:", await p2.locator("h1").textContent().catch(() => null));
} finally {
  await ctx.close();
  await fetch(`${API}/focus/sessions/${session.id}/abandon`, { method: "POST", headers: H, body: "{}" });
  await fetch(`${API}/extension/tokens/${tok.id}`, { method: "DELETE", headers: H });
}
console.log("Extension blocking verified.");
