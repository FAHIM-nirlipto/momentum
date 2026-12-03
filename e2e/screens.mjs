// Real-browser smoke test: signs in as the demo user and opens every screen, failing on page errors, console errors,
// failed API calls (except expected 403 plan limits) and error states. Screenshots go to e2e/screenshots.
//   node e2e/screens.mjs            (needs the app on http://localhost:5181 and Playwright installed)
// Playwright is resolved from PLAYWRIGHT_DIR (folder that contains node_modules/playwright) or the normal resolution.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, "x.js") : import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.APP_URL ?? "http://localhost:5181";
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")), "screenshots");
fs.mkdirSync(OUT, { recursive: true });

const ROUTES = [
  "/today", "/planner", "/goals", "/focus/history", "/distractions", "/time", "/time/audit", "/habits", "/habits/new",
  "/behavior", "/academy", "/academy/tracks/java-backend", "/coach", "/review/daily", "/review/weekly", "/analytics",
  "/growth", "/groups", "/settings", "/settings/preferences", "/settings/notifications", "/settings/privacy", "/settings/plan",
  "/focus",
];

async function signIn(page, login) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email or username").fill(login);
  await page.getByLabel("Password").fill("Momentum2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/(today|onboarding)/, { timeout: 15000 });
}

const problems = [];
const browser = await chromium.launch();
for (const [who, routes, width] of [["demo", ROUTES, 1280], ["demo", ["/today", "/planner", "/habits", "/focus"], 375], ["admin", ["/admin"], 1280]]) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  let current = "";
  page.on("pageerror", (e) => problems.push(`[${who} ${current}] page error: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|favicon|React Router Future Flag/.test(m.text())) problems.push(`[${who} ${current}] console: ${m.text()}`);
  });
  page.on("response", (r) => {
    if (r.url().includes("/api/") && r.status() >= 400 && r.status() !== 403 && !r.url().includes("/auth/refresh")) {
      problems.push(`[${who} ${current}] ${r.status()} ${r.request().method()} ${r.url().replace(BASE, "")}`);
    }
  });
  await signIn(page, who);
  for (const route of routes) {
    current = route;
    await page.goto(`${BASE}${route}`);
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(400);
    const err = await page.getByText(/couldn't load this|Something went wrong/i).count();
    if (err) problems.push(`[${who} ${route}] error state visible`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (overflow) problems.push(`[${who} ${route}] horizontal overflow at ${width}px`);
    await page.screenshot({ path: path.join(OUT, `${who}-${width}${route.replace(/\//g, "_")}.png`), fullPage: false });
  }
  await context.close();
}
await browser.close();
if (problems.length) {
  console.log(`PROBLEMS (${problems.length}):\n` + problems.join("\n"));
  process.exit(1);
}
console.log(`All screens OK (${ROUTES.length} routes desktop + mobile + admin).`);
