# MOMENTUM - Project Plan

Status as of December 2026. "Done" means implemented in the backend with automated tests where noted; the web screens for
many modules are being finished in parallel (Phase 11).

## Delivered phases

| Phase | Scope | Status | Delivered |
|---|---|---|---|
| 1 | Research and product definition | Done | [RESEARCH_FINDINGS.md](RESEARCH_FINDINGS.md), [COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md), [BEHAVIORAL_SCIENCE_NOTES.md](BEHAVIORAL_SCIENCE_NOTES.md), [SOURCE_REFERENCES.md](SOURCE_REFERENCES.md), [MOBILE_ROADMAP.md](MOBILE_ROADMAP.md): five problems, competitor gaps, design rules, platform capability matrix. |
| 2 | Foundation: identity, users, security | Done | Spring Boot 3.5 / Java 21 modular monolith, Flyway V1, register/login, JWT 15 min + rotating refresh cookie with reuse detection, BCrypt(12), rate limits, profile and settings with tracking switches, onboarding, audit log, export / erase / delete account, `SecretsGuard`. Tests: `AuthIntegrationTest`, `SecurityPrivacyIntegrationTest`. |
| 3 | Purpose and planning | Done | Flyway V2: goal hierarchy (vision -> weekly), milestones, dependencies with cycle check, reviews, computed progress and pace, focus hint (3 goals); tasks, daily plan with draft and realism warnings, hourly time blocks. Tests: `GoalMathTest`, `GoalPlanningIntegrationTest`. |
| 4 | Deep focus and distraction management | Done | Flyway V3: timestamp-based focus sessions (timer/open, pause, extend, caps, stale closing), two-tap distraction capture, distraction list with five rules, focus schedules, overrides with reasons, opt-in site usage. Tests: `FocusClockTest`, `FocusIntegrationTest`. |
| 5 | Habits and behaviour change | Done | Flyway V4: BUILD/REDUCE habits with minimum version, stacking, recovery plan; consistency + recovery stats; nine-step behaviour plans, triggers, replacements, urges/slips, distress detection. Tests: `HabitMathTest`, `HabitIntegrationTest`. |
| 6 | Time tracking and Skill Academy | Done | Flyway V5: timer + manual entries without overlaps, value ratings, day/week reports, time audits; 16 curated roadmap templates loaded at start-up, personal learning paths, sessions, rubric/project assessments, mastery rule. Tests: `TimeIntegrationTest`, part of `CoachAcademyIntegrationTest`. |
| 7 | Reflection and coach | Done | Flyway V6 (part): evening review, free journal, weekly review with frozen snapshot; rules coach with observation/reason, chat, conversation history with retention, experiments vs baseline; AI gateway (OFF / Ollama / OpenAI-compatible) with fallback and cool-down. Tests: `CoachUnitTest`, `CoachAcademyIntegrationTest`. |
| 8 | Growth, groups, billing, analytics, admin | Done | Flyway V6 (part): XP for real actions, levels, 15 achievements, Growth Garden, personal weekly challenge; private accountability groups with opt-in numbers and group challenges; plans and entitlements (no payments); dashboard and analytics; admin metrics, user status, plan assignment, audit view. |
| 9 | Reminders and notifications | Done | Reminder engine (1-minute scheduler, dedupe keys, quiet hours, daily cap, never during focus), in-app notifications, snooze/dismiss/pause, optional Web Push (VAPID). Tested in `remindersRespectFocusSessionsQuietHoursAndTheDailyCap`. |
| 10 | Browser extension | Done (v0.1.0, load unpacked) | Chrome/Edge MV3 "Focus Guard": scoped token, minute sync, declarativeNetRequest blocking, blocked page with distraction capture and override, opt-in usage counting. Token scope tested in `SecurityPrivacyIntegrationTest`. |
| 11 | Web app, local tooling and documentation | In progress | Done: Windows no-admin scripts (`setup/start/stop/test/reset-database.bat`, portable PostgreSQL), Linux/macOS scripts, Docker Compose, design system and app shell, routing for all screens, auth/onboarding/today/focus/habits/coach/planner/review/settings screens (in progress), PWA shell, these docs. Remaining: the rest of the screens (goals, distractions incl. extension token page, time, academy, analytics, growth, groups, admin), frontend tests, end-to-end pass. |

Backend test suite: 65 tests in 11 classes, all passing on an embedded PostgreSQL.

## Next phases

| Phase | Scope | Notes |
|---|---|---|
| 12 | Finish and polish the web app | Remaining screens, accessibility review, component tests, an end-to-end smoke test of the full loop (onboarding -> plan -> focus -> review). |
| 13 | Email delivery | SMTP / transactional-mail adapter for verification and password reset (today dev logs the links); optional weekly summary email (opt-in). |
| 14 | Production hardening | Shared rate-limit store + trusted proxy headers, CSP/HSTS at the proxy, 2FA (TOTP), account lockout delays, housekeeping jobs for old notifications/sessions/tokens, backups, monitoring, HTTPS deployment guide. |
| 15 | Payments | Stripe (web) and store billing (`subscriptions.provider` already allows STRIPE / APP_STORE / PLAY); trials, cancellation in one click, regional pricing. See [BUSINESS_STRATEGY.md](BUSINESS_STRATEGY.md). |
| 16 | Internationalisation | Externalise UI strings, locale-aware dates/numbers, first languages beyond English (e.g. Bangla), translated roadmap catalog, RTL readiness. |
| 17 | Extension to stores | Publish to Chrome Web Store and Edge Add-ons; Firefox port where feasible. |
| 18 | Android app | Native (or Capacitor + native plugins) with usage-stats/accessibility-based app blocking - [MOBILE_ROADMAP.md](MOBILE_ROADMAP.md) Phase 2. |
| 19 | iOS app | Screen Time / Family Controls entitlement (apply early) - MOBILE_ROADMAP.md Phase 3. |
| 20 | Desktop companion | App blocking and focus overlay on Windows/macOS/Linux - MOBILE_ROADMAP.md Phase 4. |
| 21 | Teams / Education | Shared programmes with privacy-respecting aggregate insights (the `TEAM` plan is defined, features are roadmap). |
| 22 | User-reported outcomes | Periodic optional "do you feel more in control?" check-in, aggregated anonymously for the admin dashboard. |

Ordering principle: finish and harden the web product (12-14) before charging money (15), and validate retention through real
progress before investing in native apps (18-20).
