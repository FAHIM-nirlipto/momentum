// Real-browser journey test with a brand-new account: register -> onboarding -> goal -> focus session with a
// distraction -> habit check-in -> coach. Fails on page errors or unexpected API errors.
//   node e2e/journeys.mjs     (app on http://localhost:5181; PLAYWRIGHT_DIR as in screens.mjs)
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, "x.js") : import.meta.url);
const { chromium } = require("playwright");
const BASE = process.env.APP_URL ?? "http://localhost:5181";

const problems = [];
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
page.on("response", (r) => {
  if (r.url().includes("/api/") && r.status() >= 400 && !r.url().includes("/auth/refresh")) problems.push(`${r.status()} ${r.request().method()} ${r.url().replace(BASE, "")}`);
});
if (process.env.DEBUG) page.on("response", (r) => r.url().includes("/api/") && console.log("    ", r.status(), r.request().method(), r.url().replace(BASE, "")));
const step = async (name, fn) => {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    problems.push(`${name}: ${e.message.split("\n")[0]}`);
    console.log(`FAIL ${name}`);
    await page.screenshot({ path: `e2e/screenshots/fail-${name.replace(/\W+/g, "-")}.png` });
  }
};

const user = "e2e" + Date.now().toString().slice(-7);

await step("register", async () => {
  await page.goto(`${BASE}/register`);
  await page.getByLabel("Your name").fill("E2E Tester");
  await page.getByLabel("Username").fill(user);
  await page.getByLabel("Email").fill(`${user}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("Momentum2026");
  await page.getByRole("button", { name: /create|start/i }).click();
  await page.waitForURL(/onboarding/, { timeout: 15000 });
});

await step("onboarding", async () => {
  await page.getByText("Deep focus", { exact: true }).click();
  await page.getByText("Learning a skill", { exact: true }).click();
  for (let i = 0; i < 8; i++) {
    const create = page.getByRole("button", { name: "Create my plan" });
    if (await create.isVisible()) {
      await create.click();
      break;
    }
    await page.getByRole("button", { name: "Next" }).click();
    await page.waitForTimeout(200);
  }
  await page.getByRole("button", { name: /Go to today/ }).click();
  await page.waitForURL(/today/, { timeout: 15000 });
});

await step("create goal", async () => {
  await page.goto(`${BASE}/goals`);
  await page.getByRole("button", { name: /New goal/ }).first().click();
  await page.locator("#gf-title").fill("Ship my portfolio site");
  await page.getByRole("button", { name: "Create goal" }).click();
  await page.getByText("Ship my portfolio site").first().waitFor({ timeout: 10000 });
});

await step("focus session with a distraction", async () => {
  await page.goto(`${BASE}/focus`);
  await page.getByLabel("By the end of this session I will have…").fill("Write the hero section");
  await page.getByRole("button", { name: /Start focus/ }).click();
  await page.getByRole("button", { name: /I got distracted/ }).click();
  await page.getByRole("button", { name: /Messages|Social media|Random browsing/ }).first().click();
  await page.getByRole("button", { name: "Log it & return" }).click();
  await page.getByText(/return to/i).first().waitFor({ timeout: 10000 });
  await page.getByRole("button", { name: /Finish/ }).first().click();
  await page.getByRole("radio", { name: "Yes" }).first().click();
  await page.getByRole("button", { name: /Save & see summary/ }).click();
  await page.waitForURL(/focus\/sessions\//, { timeout: 15000 });
  await page.getByText(/Write the hero section/).first().waitFor();
});

await step("quick habit + one-tap check-in", async () => {
  await page.goto(`${BASE}/habits/new`);
  await page.getByRole("button", { name: "Read", exact: true }).click();
  await page.getByRole("button", { name: /Create habit/ }).click();
  await page.waitForURL(/\/habits\/[0-9a-f-]{36}$/, { timeout: 10000 });
  await page.goto(`${BASE}/today`);
  await page.getByRole("button", { name: /^Done: Read 10 pages/ }).first().click();
  await page.getByText("Done", { exact: true }).first().waitFor({ timeout: 10000 });
});

await step("coach chat (rules mode)", async () => {
  await page.goto(`${BASE}/coach`);
  await page.getByPlaceholder(/Ask about focus/).fill("I cannot focus on coding for more than 10 minutes");
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByText(/realistic next step/i).first().waitFor({ timeout: 15000 });
});

await step("weekly review loads my numbers", async () => {
  await page.goto(`${BASE}/review/weekly`);
  await page.getByText(/focus/i).first().waitFor();
});

await browser.close();
if (problems.length) {
  console.log(`\nPROBLEMS (${problems.length}):\n` + problems.join("\n"));
  process.exit(1);
}
console.log(`\nAll journeys passed for new user ${user}.`);
