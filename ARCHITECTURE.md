# MOMENTUM - Architecture

MOMENTUM is a **modular monolith**: one Spring Boot application with one PostgreSQL database, split into modules by package.
A React single-page app and a Chrome extension talk to it over one versioned JSON API (`/api/v1`). Native apps are planned on
the same API ([MOBILE_ROADMAP.md](MOBILE_ROADMAP.md)).

## Overview

```
 +---------------------+     +--------------------------+     +----------------------+
 | Web app (React SPA) |     | Focus Guard (Chrome MV3) |     | Future: Android/iOS/ |
 | Vite dev :5181      |     | X-Momentum-Token         |     | desktop (same API)   |
 +----------+----------+     +------------+-------------+     +----------+-----------+
            | /api (same-origin proxy)    | /api/v1/extension/*          |
            v                             v                              v
 +-----------------------------------------------------------------------------------+
 |  Spring Boot backend :8096  (Java 21, stateless JSON, /api/v1)                    |
 |                                                                                   |
 |  security: RateLimitFilter -> JwtAuthenticationFilter -> ExtensionTokenFilter     |
 |                                                                                   |
 |  identity  user  onboarding  notification  admin  billing  analytics              |
 |  goal  planning  focus  distraction  habit  behavior  time  academy               |
 |  reflection  coach (RulesCoach + AiGateway)  growth  social                       |
 |                                                                                   |
 |  common: Db helpers, ApiResponse/ErrorBody, ApiException, AuditService, TimeMath  |
 |  schedulers: ReminderEngine (1 min), AI retention (6 h), rate-limit eviction      |
 +----------------+-----------------------------------------+------------------------+
                  | JDBC (JPA + JdbcTemplate)               | HTTP (optional)
                  v                                         v
     +----------------------------+            +-------------------------------+
     | PostgreSQL 17 :5434        |            | LLM provider (OFF by default) |
     | Flyway V1..V6              |            | Ollama / OpenAI-compatible    |
     +----------------------------+            +-------------------------------+
                                                Web Push (VAPID, optional)
```

## Backend modules

Package root `com.momentum`. All endpoints are under `/api/v1`, return `{"data": ...}` on success and
`{"error": {"code", "message", "fields"}}` on failure. Full list: Swagger UI at `/swagger-ui.html`.

| Module | Responsibility | Main endpoints |
|---|---|---|
| `identity` | Register, login, refresh rotation with reuse detection, logout, password reset/change, email verify | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email`, `/auth/change-password`; `GET /auth/me` |
| `user` | Profile, settings (incl. tracking switches), export, erase records, delete account | `GET/PUT /users/me/profile`, `GET/PUT /users/me/settings`, `GET /users/me/export`, `POST /users/me/erase-records`, `POST /users/me/delete-account` |
| `onboarding` | Short onboarding that becomes a starter plan (goal, habit to build, habit to reduce + behaviour plan, learning path) | `GET/POST /onboarding` |
| `goal` | Goal hierarchy VISION -> LONG_TERM -> YEARLY -> QUARTERLY -> MONTHLY -> WEEKLY, milestones, dependencies (cycle check), reviews, computed progress and pace | `/goals`, `/goals/tree`, `/goals/{id}`, `/goals/{id}/status`, `/goals/{id}/milestones`, `/goals/milestones/{id}/done`, `/goals/{id}/dependencies`, `/goals/{id}/reviews` |
| `planning` | Tasks, daily plan (main outcome + 3 priorities), draft plan, hourly time blocks, "what now", realism warnings | `/tasks`, `/plans/today`, `/plans/now`, `/plans/day/{date}`, `/plans/day/{date}/draft`, `/plans/day/{date}/blocks`, `/plans/blocks/{id}` |
| `focus` | Focus sessions (TIMER/OPEN), pause/resume/extend/complete/abandon, in-session distraction capture, stats | `/focus/sessions`, `/focus/current`, `/focus/sessions/{id}/pause|resume|extend|complete|abandon|distractions`, `/focus/stats` |
| `distraction` | Distraction events and patterns, distraction list (rules), focus schedules, overrides, extension tokens and the extension contract | `/distractions`, `/distractions/stats`, `/distractions/items`, `/distractions/schedules`, `/distractions/overrides`, `/extension/tokens`, `/extension/config`, `/extension/usage`, `/extension/distractions`, `/extension/overrides` |
| `habit` | BUILD and REDUCE habits, daily logs (DONE/PARTIAL/SKIPPED/MISSED/RESCHEDULED/SLIP), consistency + recovery stats, analytics | `/habits`, `/habits/analytics`, `/habits/{id}`, `/habits/{id}/status`, `/habits/{id}/logs`, `/habits/{id}/logs/{date}` |
| `behavior` | Nine-step behaviour-change plans, triggers, replacement behaviours, urges/slips, distress detection | `/behavior/steps`, `/behavior/plans`, `/behavior/plans/{id}/triggers|replacements|events|status` |
| `time` | Manual time tracking, timer, categories, value ratings, day/week reports, time audits | `/time/categories`, `/time/entries`, `/time/timer`, `/time/timer/start|stop`, `/time/report/day/{date}`, `/time/report/week/{date}`, `/time/audits/{period}/{date}` |
| `academy` | Skill-roadmap catalog (16 tracks), personal learning paths, modules, items, sessions, assessments, quizzes, analytics | `/academy/tracks`, `/academy/paths`, `/academy/paths/{id}/modules|sessions`, `/academy/modules/{id}/items|assessments|quiz`, `/academy/items/{id}`, `/academy/analytics` |
| `reflection` | Private journal (evening review + free entries), weekly review with frozen snapshot | `/journal`, `/journal/daily/{date}`, `/journal/{id}`, `/reviews/weekly`, `/reviews/weekly/{date}` |
| `coach` | Rules-based recommendations, chat (rules or LLM), conversations, experiments, AI gateway | `/coach/status`, `/coach/recommendations`, `/coach/recommendations/refresh`, `/coach/recommendations/{id}/decision`, `/coach/chat`, `/coach/conversations`, `/coach/experiments` |
| `growth` | XP (real actions only), levels, achievements, Growth Garden, personal bests, personal weekly challenge | `GET /growth` |
| `social` | Private accountability groups (invite code), opt-in shared numbers, posts, group challenges, cheers | `/groups`, `/groups/join`, `/groups/{id}`, `/groups/{id}/sharing|posts|challenges|invite-code|cheer|membership` |
| `billing` | Plans and feature entitlements (no payment provider yet) | `GET /billing/plans` (public), `GET /billing/me` |
| `analytics` | Today dashboard aggregate, analytics overview (7-365 days), monthly report | `GET /dashboard`, `/analytics/overview`, `/analytics/monthly` |
| `notification` | In-app notifications, preferences, pause, Web Push subscriptions, reminder engine | `/notifications`, `/notifications/unread-count`, `/notifications/{id}/read|dismiss|snooze`, `/notifications/read-all`, `/notifications/preferences`, `/notifications/pause`, `/notifications/push-config`, `/notifications/push-subscriptions` |
| `admin` | Aggregate product metrics, user status, plan assignment, audit log; public system status | `/admin/dashboard`, `/admin/users`, `/admin/users/{id}/status|plan`, `/admin/audit`, `GET /system/status` |

Cross-cutting packages: `security` (filters, JWT, rate limiter, `CurrentUser`), `config` (properties, `SecretsGuard`,
`DevDataSeeder`, clock, BCrypt), `common` (`Db`, `Ids`, `TimeMath`, errors, audit).

## Data access

| Where | Approach | Why |
|---|---|---|
| `identity`, `user`, `notification`, `common.audit` | Spring Data JPA entities + repositories | Classic aggregate CRUD with few, stable fields; benefits from entity lifecycle and repositories. |
| All domain modules (goal, planning, focus, distraction, habit, behavior, time, academy, reflection, coach, growth, social, billing, analytics, admin) | `JdbcTemplate` with hand-written SQL via the small `common.Db` helper | Most screens are aggregations (sums by local date, `FILTER` clauses, `generate_series`, JSONB, partial unique indexes, `ON CONFLICT`). Plain SQL keeps them explicit and fast, avoids N+1 and lazy-loading surprises, and makes the owner filter visible in every statement. |

Rules for domain SQL:

- Every statement includes `user_id = ?` for the caller; ids from requests are checked with `Db.requireOwned` (404 for
  foreign ids).
- Results are returned as maps with camelCase aliases straight to JSON.
- Derived numbers (goal progress and pace, habit consistency, focus time) are **computed on read** by pure functions
  (`GoalMath`, `HabitMath`, `FocusClock`) and never stored, so they cannot drift.
- Schema changes only through Flyway (`ddl-auto: none`).

## Timing model

- **Focus sessions are timestamp-based** (`focus/FocusClock`): elapsed = end-or-now - started - paused seconds - current open
  pause. Nothing counts down in the browser or on the server, so sleeping tabs, suspended laptops and refreshes cannot cause
  drift. The client only renders what the server computes.
- **Crediting caps:** a TIMER session never credits more than its planned length; an OPEN session at most 8 hours. A live
  session left more than 12 hours beyond its expected end (or paused for 12 hours) is closed automatically without counting the
  extra time.
- One live session per user is enforced by a partial unique index.
- A finished session is mirrored into time tracking (task category, else "Deep Work") unless that would overlap an entry.
- **Local days:** each user has an IANA time zone; `local_date` / `*_minute` columns store the user's local day and minute, so
  "today" and daily reports follow the user, not the server. `config` provides a `Clock` bean so tests can move time.
- The product language is "time in session", not "attention" - a timer is not proof of concentration.

## Scheduling

Spring `@Scheduled` with a pool of 4 threads:

| Job | Interval | What |
|---|---|---|
| `notification.service.ReminderEngine.run` | every 60 s (`app.scheduler.reminder-interval-ms`), first after 30 s; off with `SCHEDULER_ENABLED=false` | Plan, block-start, habit, learning, evening-review and weekly-review reminders, plus optional hourly check-ins. Skips users with a live focus session, in quiet hours, paused, or over the daily cap (`max_per_day`, default 6); skips reminders whose task is already done. Each reminder has a per-day `dedupe_key` (unique), so several nodes can run it safely. |
| `coach.CoachService.applyRetention` | every 6 h | Deletes AI conversations past each user's retention. |
| Rate-limiter eviction | every 5 min | Drops idle buckets. |

Delivery: the notification row is the in-app notification (the web app polls); with `browser_push` on and VAPID keys
configured it is also sent as Web Push. Every attempt is logged in `notification_delivery_logs`.

## Security pipeline

`RateLimitFilter` (per IP, auth + coach chat) -> `JwtAuthenticationFilter` (Bearer JWT, account must be ACTIVE, sets MDC
`userId`/`requestId` for logs) -> `ExtensionTokenFilter` (only for the 4 extension paths). Stateless sessions, CSRF off,
JSON 401/403 handlers. Details: [PRIVACY_AND_SECURITY.md](PRIVACY_AND_SECURITY.md).

## AI

`coach/AiGateway` is the only path to a model and never throws; `RulesCoach` is the always-available fallback and the only
source of recommendations. Details: [AI_SETUP.md](AI_SETUP.md).

## Frontend

`frontend/` - React 18, TypeScript (strict), Vite 5, Tailwind CSS v4, TanStack Query 5, Zustand, Radix primitives, Recharts,
lucide-react, sonner, react-hook-form + zod. Conventions: [frontend/CONVENTIONS.md](frontend/CONVENTIONS.md).

- **The backend owns all business rules.** The UI sends intent and renders computed fields (progress, consistency, timing).
- **Routing** (`src/App.tsx`, all screens lazy-loaded):
  - public: `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`;
  - `/onboarding`; `/focus` (full-screen, no navigation shell);
  - inside the app shell (signed in + onboarded): `/today`, `/planner[/:date]`, `/goals[/:id]`, `/focus/history`,
    `/focus/sessions/:id`, `/distractions`, `/time`, `/time/audit[/:date]`, `/habits`, `/habits/new`, `/habits/:id[/edit]`,
    `/behavior`, `/behavior/new`, `/behavior/:id`, `/academy`, `/academy/tracks/:code`, `/academy/paths/:id[/session]`,
    `/coach`, `/review/daily[/:date]`, `/review/weekly[/:date]`, `/analytics`, `/growth`, `/groups[/:id]`,
    `/settings[/:tab]`, `/admin` (role ADMIN).
- **Data:** `src/lib/api.ts` (`http.get/post/put/del`, unwraps `{data}`, typed `ApiError` with field errors). On 401 it does a
  single-flight `POST /auth/refresh` (HttpOnly cookie) and retries once. TanStack Query keys start with the area name
  (`["goals"]`, `["dashboard"]` ...); mutations go through `useAction` which invalidates related keys and toasts errors.
- **State:** server state in TanStack Query; auth (access token in memory, user) in a small Zustand store.
- **Design tokens:** CSS variables in `src/index.css` (`--bg`, `--surface`, `--fg`, `--accent`, `--spark`, `--success`,
  `--danger`, `--warning`, `--info`, `--chart-1..`), exposed as Tailwind classes (`bg-surface`, `text-accent` ...). No hex
  colours in components; dark mode switches the tokens.
- **PWA:** `public/manifest.webmanifest` and `public/sw.js` (offline app shell + Web Push; API responses are never cached).
- **Dev/prod serving:** Vite dev server on 5181 proxies `/api` to 8096; in Docker, nginx serves `dist/` and proxies `/api` to
  the backend. Same origin in both cases, so the `SameSite=Strict` refresh cookie works.
- All 33 routes are implemented; `e2e/screens.mjs` opens every screen (desktop, 375 px mobile, admin) and `e2e/journeys.mjs` runs the main user journeys in a real browser.

## Browser extension

`extension/` - Manifest V3 service worker (`background.js`) that fetches `/extension/config` every minute and converts the
user's website rules into `declarativeNetRequest` redirect rules to `blocked.html`; `blocked.js` records a distraction or an
override; `popup.js` handles connection. Auth via a scoped personal access token. Details:
[BROWSER_EXTENSION_SETUP.md](BROWSER_EXTENSION_SETUP.md).

## Multi-platform plan

The API is client-neutral (JSON, bearer tokens, server-computed timing, per-user time zone), so native clients reuse it as is.
Platform-specific enforcement (Android accessibility/usage stats, iOS Screen Time / Family Controls, desktop app blocking) is
planned per platform - see [MOBILE_ROADMAP.md](MOBILE_ROADMAP.md) and the capability matrix in
[RESEARCH_FINDINGS.md](RESEARCH_FINDINGS.md).

## Deployment shape

- `docker-compose.yml`: `db` (postgres:17), `backend` (multi-stage Maven build -> JRE 21, non-root, `prod` profile),
  `frontend` (Node 20 build -> nginx 1.27).
- Configuration only via environment variables (`.env.example` lists them). White-label name via `APP_NAME`.
- Single node today (in-memory rate limiter). The reminder engine is already multi-node safe (dedupe keys).

## Testing strategy

| Layer | Tool | What |
|---|---|---|
| Pure logic | JUnit 5 | `FocusClockTest` (timing, sleep, caps), `HabitMathTest` (consistency, partial = 0.5, recovery, weekly targets, no-shame messages), `GoalMathTest` (progress, pace), `CoachUnitTest` (AI off/fallback/cool-down, quiz validation, distress, intents, experiments, mastery, XP) |
| API + DB integration | Spring Boot Test + MockMvc + **embedded PostgreSQL (zonky)** with the real Flyway migrations, one shared context, controllable clock | `AuthIntegrationTest`, `SecurityPrivacyIntegrationTest` (owner isolation, admin, extension token scope, export/erase/delete, rate limiter), `GoalPlanningIntegrationTest`, `FocusIntegrationTest`, `HabitIntegrationTest`, `TimeIntegrationTest`, `CoachAcademyIntegrationTest` (onboarding, mastery, rules coach, experiments, reminders) |
| Frontend | Vitest + Testing Library (jsdom) | `src/**/*.test.ts(x)` |

65 backend tests in 11 classes; run everything with `test.bat`. No Docker or running database is needed. The test profile
disables the scheduler, the seed data and AI, and raises rate limits.
