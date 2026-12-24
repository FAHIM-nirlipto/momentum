# Implementation status

_Last updated: 2026-12-23 (garden & resilience pass)_

## Verified

| Check | Result |
|---|---|
| Backend tests (`mvn test`, JUnit 5 + MockMvc + embedded PostgreSQL) | **78 / 78 pass** (14 classes: focus timing, habits, goals/planning, time, academy/coach, evidence features, security/privacy, auth, self-rating) |
| Frontend unit tests (`vitest`) | **10 / 10 pass** |
| Type-check + production build (`tsc -b && vite build`) | clean |
| Browser: every screen (`e2e/screens.mjs`) | 24 routes on desktop, key routes at 375 px, admin: no page errors, no failed API calls, no horizontal overflow |
| Browser: user journeys (`e2e/journeys.mjs`) | new account -> register -> onboarding -> goal -> focus session + distraction capture + review -> habit -> coach chat -> weekly review: **all pass** |
| Browser extension (`e2e/extension.mjs`) | loaded unpacked in Chromium, connected with a token, focus session started: `youtube.com` is redirected to the capture page |
| API smoke (all GET endpoints as `demo`) | 53 / 53 return 200 |
| Local run on Windows | `setup.bat` / `start.bat` / `stop.bat` / `reset-database.bat` exercised on this machine (portable PostgreSQL 17 on port 5434, no Docker, no admin rights) |

## Definition of done (from the brief)

| Requirement | Status |
|---|---|
| Register, profile | done |
| Onboarding (progressive, skippable) -> starter plan | done |
| Life/career goal -> milestones, hierarchy, dependencies, reviews | done |
| Daily tasks, daily plan, hourly blocks with accountability actions | done |
| Deep-focus sessions (timer/continuous, pause, extend, review) | done |
| Distraction & interruption capture | done (in session, outside, from the extension) |
| Positive habits + habits to reduce + habit stacking + recovery | done |
| Behaviour-change plans for unwanted habits | done (9 steps, urges/slips, replacements, insights, support suggestion) |
| Habit consistency tracking (consistency + recovery, not shame streaks) | done |
| Manual time tracking, corrections, idle trim, daily/weekly report, time audit | done |
| Skill roadmap (16 curated tracks + custom), learning sessions, exercises/projects, assessments | done |
| AI coach when configured; core works without any AI key | done (rules coach default; Ollama / OpenAI-compatible optional) |
| Daily journal, weekly review with snapshot | done |
| Analytics (focus, habits, time, distractions, learning, goals; monthly report) | done |
| Notifications & privacy settings, export, erase, delete account | done |
| Runs locally on Windows, data persists across restarts | done |
| Automated tests pass | done |

Second pass (migration V7): 22 evidence-based features from the book notes - see the table at the end of
[PRODUCT_DECISIONS.md](PRODUCT_DECISIONS.md) (implementation intentions, habit-strength model + automaticity check,
miss-reason troubleshooter, WOOP goals, park-it notes, inbox capture, estimate multiplier, spaced reviews, stop-doing review ...).

Also delivered: Growth Garden + XP/achievements (ethical, toggleable), accountability groups with opt-in sharing and
shared challenges (no leaderboards), subscription architecture with entitlements (Free core forever), admin dashboard
with privacy-respecting product metrics, PWA (manifest, offline shell, web-push handler), Chrome/Edge extension.

## UX redesign (2026-12-10) - "simple enough to use on a bad day"

Third pass, frontend only (no API or schema change), driven by a re-read of *Atomic Habits* and the *Powerful Focus*
summary for **simplicity and friction**, not features:

| Change | Book idea |
|---|---|
| 16 sidebar items -> **5 areas** (Today, Focus, Habits, Grow, Reflect); each area's tools are tabs (`components/layout/nav.ts`); Settings/theme/admin/sign-out in the avatar menu | PF day 5 eliminate the non-essential; AH ch. 6 make the right cue obvious |
| **Today = guided day**: Plan -> Do -> Close stepper; inline 1-minute morning plan (win + up to 3 key tasks as chips, add a task inline); one big **Next step** card with one-tap *Start focus* / *Just 2 minutes* / *Mark done*; evening switches the card to *Close the day* | PF day 7 write three key tasks; AH ch. 12 fewer steps; AH ch. 13 two-minute rule |
| Habits: one-tap circle check-in with celebration, *Tiny* button, everything else in a "..." menu; grouped Morning/Afternoon/Evening; short "Never miss twice" line instead of a banner per card | AH ch. 5, 13, 15, 16 |
| New habit: **one-sentence quick form** ("After I ___, I will ___" + tiny version + time of day + identity) with 6 starter ideas; the 5-step designer is "Design in detail" | AH ch. 2, 5, 13 |
| Focus start: task chips, outcome, duration (incl. 2 min, remembered), ritual as 4 toggle chips, Start; depth/break/sound under "More options" | AH ch. 13 ritualise the start; PF day 7 |
| Global **Capture** (header button or `N` key) -> task list | PF day 5 internal distractions; GTD capture |
| Evening review: 2 core questions (one win, one adjustment) + mood/energy; the other five under "Go deeper" | AH ch. 20 review; keep the close to 2 minutes |
| Planner: focus time / rest / intention collapsed; estimate multiplier shown inline | PF day 5 simplify |
| Weekly review: 3 guided steps (Look back -> Keep/shrink/drop -> Reflect & next week); detail cards collapsed | AH ch. 20; PF day 5 zero-based thinking |
| Goal detail: **"What moves this goal"** card on top (next action + *Focus on it*, linked habits/paths or a nudge to add one); sub-goals, dependencies, check-in, status collapsed; breadcrumb overlap fixed | AH ch. 1 systems over goals |
| Goal form: 4 essentials (what, level, part of, why, by when); "Plan for the hard moment" (WOOP) and "More options" collapsible | PF day 2-3 clarity |
| Skills: your paths first (+ "Log a practice session"), one spaced review at a time, track catalogue and stats collapsed | PF day 6 learn by doing |
| Distractions: **"Your biggest pull"** card with one thing to try (environment fix for external, capture + 10-minute wait for internal); recent list shows 5 | AH ch. 6; PF day 5 |
| Time: 4 headline numbers instead of 8 (dropped "not tracked") | no judgement of untracked time |
| Habit detail: today's one-tap check-in at the top, 3 stats (consistency, back on track, repetitions), deeper charts collapsed (3400 -> 2000 px on a phone) | AH ch. 11 repetitions not days |
| Habit check-in toast adds "+1 vote for: <identity>" | AH ch. 2 identity |
| Focus session end: "+N min of focused time" shown first; outcome + one rating; "park it" appears only when the work isn't finished; energy/note collapsed; "Yes" auto-ticks the task | AH ch. 15 immediate reward |
| Mobile: every feature grid gets `grid-cols-1` (Insights scrolled sideways at 375 px); area tabs drop icons on small screens; focus history shows 8 sessions + "Show all" | |

Verified: `tsc` + `vite build` clean, vitest 8/8, `e2e/journeys.mjs` all pass (journey now also covers quick habit +
one-tap check-in), `e2e/screens.mjs` 24 routes desktop + 375 px + admin OK.

## Garden & resilience pass (2026-12-23)

Fourth pass, after a visual review of every screen with fresh screenshots:

| Change | Why |
|---|---|
| **Growth Garden redesign** (`features/growth/Growth.tsx` + garden keyframes in `index.css`): each plant now has a deterministic per-plant look (stem lean, 3 pot shapes, petal colour, sway phase - FNV hash of type+id), six visually distinct stages (seed with first crack -> cotyledon sprout -> small plant -> leafy with back-layer depth -> bud -> six-petal flower with a side bud), a slow breeze sway, dew drops + halo when watered, stage progress dots on each card, staggered card entrance. All colours stay design tokens, so dark mode works; `prefers-reduced-motion` disables all of it via the existing global rule. | The garden is the emotional centre of the app and every plant looked identical. |
| **Screen error boundary** (`components/ScreenErrorBoundary.tsx`, wrapped around the AppShell `<Outlet/>`): a render crash in one screen shows a retryable error card instead of blanking the app; remounts on navigation. | A crash in one lazy screen used to white-screen everything inside the shell. |
| **Admin fix**: `/admin` crashed (`feelingBetterPct` of undefined) because the running jar predated the V8 self-rating commit; rebuilt the jar, and the frontend now treats `userReportedImprovement` as optional so a version-skewed backend degrades to a hidden tile instead of a crash. | Found by the screens sweep. |

Verified: backend 78/78, vitest 10/10, `tsc` + `vite build` clean, `e2e/screens.mjs` 24 routes desktop + 375 px + admin OK,
`e2e/journeys.mjs` all 6 pass. Garden checked by screenshot in light and dark at all six stages (API response mocked to cover them).

## Known limitations (honest)

- **Not automatic app tracking.** The web app records manual entries, focus sessions and (opt-in) extension minutes for
  the user's own listed websites only. Desktop/mobile app usage needs native apps - see [MOBILE_ROADMAP.md](MOBILE_ROADMAP.md).
- **Blocking** works only for websites, only in Chrome/Edge with the extension installed. The web app cannot block other apps.
- **Email delivery is not wired**: password-reset and verification links are written to the backend log in the dev profile.
- **Payments are not integrated**: plans are assigned by an admin (`/admin`). No prices are shown.
- **Web push** needs VAPID keys (`VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`) and the production build (service worker); in-app notifications work without it.
- **AI quiz mode** and the AI chat path are implemented and unit-tested with a failing provider, but were not run against a real model in this session (no model was configured). The rules coach was verified end to end.
- **Rate limiting** is in-memory and per instance; behind a reverse proxy configure forwarded headers first.
- No 2FA; English UI only. (CSP/HSTS headers were added 2026-12-23: API in SecurityConfig, SPA in frontend/security-headers.conf.)
- The "Powerful Focus" PDF provided is a third-party summary, so ideas attributed to it are marked second-hand in the research notes.

## Remaining work / next phase

1. Native companions: Android (UsageStatsManager, opt-in) and iOS (Screen Time APIs with the Family Controls entitlement) - see MOBILE_ROADMAP.md.
2. Email delivery (password reset, verification, optional weekly summary).
3. Payments (Stripe) on top of the existing entitlement layer.
4. Real-model evaluation of the AI coach and quiz prompts; Bangla/other UI languages.
5. Security hardening for public deployment: distributed rate limiting, 2FA (CSP/HSTS done).
6. ~~"User-reported improvement" metric~~ Done 2026-12-23: optional 1-5 self-rating on the weekly review (V8), shown on the admin dashboard only as an aggregate of 5+ people over 30 days.
