# Implementation status

_Last updated: 2026-12-03 (first complete local release)_

## Verified

| Check | Result |
|---|---|
| Backend tests (`mvn test`, JUnit 5 + MockMvc + embedded PostgreSQL) | **76 / 76 pass** (13 classes: focus timing, habits, goals/planning, time, academy/coach, evidence features, security/privacy, auth) |
| Frontend unit tests (`vitest`) | **8 / 8 pass** |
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

## Known limitations (honest)

- **Not automatic app tracking.** The web app records manual entries, focus sessions and (opt-in) extension minutes for
  the user's own listed websites only. Desktop/mobile app usage needs native apps - see [MOBILE_ROADMAP.md](MOBILE_ROADMAP.md).
- **Blocking** works only for websites, only in Chrome/Edge with the extension installed. The web app cannot block other apps.
- **Email delivery is not wired**: password-reset and verification links are written to the backend log in the dev profile.
- **Payments are not integrated**: plans are assigned by an admin (`/admin`). No prices are shown.
- **Web push** needs VAPID keys (`VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`) and the production build (service worker); in-app notifications work without it.
- **AI quiz mode** and the AI chat path are implemented and unit-tested with a failing provider, but were not run against a real model in this session (no model was configured). The rules coach was verified end to end.
- **Rate limiting** is in-memory and per instance; behind a reverse proxy configure forwarded headers first.
- No CSP/HSTS headers yet; no 2FA; English UI only.
- The "Powerful Focus" PDF provided is a third-party summary, so ideas attributed to it are marked second-hand in the research notes.

## Remaining work / next phase

1. Native companions: Android (UsageStatsManager, opt-in) and iOS (Screen Time APIs with the Family Controls entitlement) - see MOBILE_ROADMAP.md.
2. Email delivery (password reset, verification, optional weekly summary).
3. Payments (Stripe) on top of the existing entitlement layer.
4. Real-model evaluation of the AI coach and quiz prompts; Bangla/other UI languages.
5. Security hardening for public deployment: CSP/HSTS, distributed rate limiting, 2FA.
6. "User-reported improvement" metric (a short periodic self-rating) for the admin product dashboard.
