# MOMENTUM - Privacy and Security

MOMENTUM holds very personal data: goals, habits someone wants to break, journal entries, distraction patterns. The design
rule is simple: **your records are yours, private by default, exportable and deletable, and never sold.** This document
describes what the code actually does today, including what is not done yet.

## Authentication

| Item | Implementation |
|---|---|
| Passwords | BCrypt, cost 12 (`config/CoreConfig`). Policy: 8-100 characters with at least one letter and one digit. |
| Login | Username or email. Wrong user and wrong password give the same message; for an unknown user a dummy BCrypt check still runs (similar timing). Failed logins are audited. Suspended/deactivated accounts cannot sign in. |
| Access token | JWT, HS256, issuer `momentum`, **15 minutes** (`app.jwt.access-token-ttl`). Claims: user id, username, roles, session family id. The web app keeps it in memory; only a non-secret "signed in before" hint is in `localStorage`. On each request the account must still be `ACTIVE`. |
| Refresh token | 32 random bytes, sent only as the cookie **`mo_refresh`**: `HttpOnly`, `SameSite=Strict`, `Path=/api/v1/auth`, `Secure` when `COOKIE_SECURE=true`, 30-day lifetime. Only its SHA-256 is stored (`user_sessions.token_hash`). |
| Rotation + reuse detection | Every refresh issues a new token and revokes the old one (`ROTATED`). If an already-rotated token is presented again, the **whole session family** is revoked (`REUSE_DETECTED`), the event is audited and the caller gets 401. |
| Logout | Revokes the session family and clears the cookie. |
| Password reset | One-time token, 30 minutes, hash stored; using it revokes all sessions. `forgot-password` always answers 202 (no account enumeration). |
| Email verification | One-time token, 2 days. |
| Change password | Requires the current password; revokes every other session family. |
| CSRF | Not needed: the API is stateless bearer-token; the only cookie is `SameSite=Strict` and path-scoped to the auth endpoints. |

## Authorization

- Every personal endpoint requires authentication; `/api/v1/admin/**` requires role `ADMIN`.
- Public without login: health/info, OpenAPI docs, the auth endpoints, `GET /api/v1/system/**`, the skill catalog
  (`GET /api/v1/academy/tracks/**`) and `GET /api/v1/billing/plans` - all non-personal.
- **Owner-scoped queries.** Every domain query filters by the caller's user id (`WHERE ... AND user_id = ?`). Lookups by id go
  through `Db.requireOwned(...)`, which answers **404 Not Found** for a foreign id (or an invalid id) - the API never confirms
  that someone else's record exists. Linked ids in requests (goal, task, habit ...) are checked the same way.
- Groups: non-members get 404; members see only what each member switched on (see below).
- Covered by `SecurityPrivacyIntegrationTest.usersCannotReadOrChangeEachOthersRecords`.

## Private by default

These are visible only to their owner - never to other users, never to admins, never shared in groups:

- goals, milestones, tasks, daily plans and time blocks;
- focus sessions, distraction events, the distraction list, schedules and override reasons;
- habits, habit logs and notes, behaviour plans, triggers, urges and slips;
- time entries, value ratings and time audits;
- learning paths, sessions, evidence and assessments;
- journal entries and weekly reviews;
- AI coach conversations, recommendations and experiments;
- XP, achievements, onboarding answers, notification history.

## Your controls

| Control | Endpoint | Notes |
|---|---|---|
| Export everything | `GET /api/v1/users/me/export` | JSON with account, profile, settings, every private table and group memberships (push subscriptions only as user agent + date). |
| Erase my records | `POST /api/v1/users/me/erase-records` | Password required. Deletes all private records, keeps the account and settings. Audited as `RECORDS_ERASED` (no content). |
| Delete account | `POST /api/v1/users/me/delete-account` | Password required. Deletes the user row; every owned row goes via `ON DELETE CASCADE`, including groups you own. |
| Delete coach chats | `DELETE /api/v1/coach/conversations[/{id}]` | One or all. |
| Revoke extension tokens | `DELETE /api/v1/extension/tokens/{id}` | Immediate. |

A test (`everyTableWithAUserIdIsCoveredByExportAndErase`) fails if a new table with a `user_id` column is not covered by
export/erase.

## Tracking switches

Stored in `user_settings`; all editable in Settings (`PUT /api/v1/users/me/settings`).

| Switch | Default | Effect |
|---|---|---|
| `extension_usage_tracking` | **off** (opt-in) | Lets the browser extension report seconds per day for sites on your own list. While off, the server rejects usage reports. |
| `ai_enabled` | on | Allows a language model for chat/quizzes - only matters if the server has an AI provider (off by default) and your plan includes it. Off = rules coach only. |
| `ai_history_enabled` | on | Saves coach conversations. Off = replies are not stored at all. |
| `ai_retention_days` | 90 | Saved conversations older than this are deleted every 6 hours (`0` = keep). |
| `track_distractions` | on | When off, the server refuses to store distraction events (from the app and from the extension). |
| `gamification_enabled` | on | Hides XP/levels on the dashboard when off. |
| Notification categories, quiet hours, daily cap, pause, browser push | see `notification_preferences` | Browser push is **off** by default and needs VAPID keys on the server. |

There is **no automatic tracking** of apps, websites or screens. Time tracking is manual (plus focus sessions mirrored into
it); the only automatic signal is the opt-in extension counter for sites you listed yourself.

Group sharing is opt-in per member and per number (`share_focus`, `share_habits`, `share_learning`, all default off). Only
this week's totals are shown - focus minutes, habit days, learning minutes. Joining a group challenge means consenting to share
that one number for the challenge period.

## Audit log

`audit_logs` records security and administrative events only: `REGISTER`, `LOGIN`, `LOGIN_FAILED`, `LOGIN_BLOCKED`, `LOGOUT`,
`REFRESH_TOKEN_REUSE`, `PASSWORD_RESET_REQUESTED`, `PASSWORD_RESET`, `PASSWORD_CHANGED`, `RECORDS_ERASED`,
`ACCOUNT_DELETED`, `API_TOKEN_CREATED`, `API_TOKEN_REVOKED`, `PLAN_CHANGED`, `ACCOUNT_STATUS`. It stores actor id, event kind,
target type/id and short details (e.g. a plan code or status). It **never** stores journal text, AI chats, habit notes or any
other private content.

## What admins can see

The admin area (`/api/v1/admin/**`, role `ADMIN`):

- **Dashboard:** aggregate counts only (users, new users, weekly actives, onboarding completion, first meaningful action,
  focus completion rate, habit logs, milestones, learning sessions, weekly reviews, plan distribution, sign-ups per day).
- **User list:** account metadata - username, email, status, onboarded flag, plan, roles, created / last login.
- **Actions:** suspend / deactivate / reactivate (non-active revokes all sessions; admins cannot change their own status),
  assign a plan. Both are audited.
- **Audit log:** the last 300 events.

Admins have **no endpoint** that returns another user's goals, habits, journal, distractions, time, learning or coach data.
Covered by `adminRoutesNeedTheAdminRoleAndNeverExposePrivateContent`.

## Secrets

- `JWT_SECRET` must come from the environment outside `dev`/`test`. `config/SecretsGuard` stops start-up when the secret is
  missing or shorter than 32 bytes, and - outside `dev`/`test` (or whenever `prod` is active) - when it still looks like a dev
  default (`dev-only...`, `test-only...`, contains `change-me`).
- The dev profile has a clearly-named dev secret and logs a warning when it is used.
- `AI_API_KEY`, `DB_PASSWORD`, `VAPID_PRIVATE_KEY` are read from the environment only. `.env` is git-ignored.
- Docker Compose refuses to start the backend without `JWT_SECRET` and runs it with the `prod` profile.
- The backend container runs as a non-root user.

## HTTP hardening

- Headers (Spring Security): `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, plus
  Spring Security's default cache-control headers. The Docker nginx adds `nosniff` and `no-referrer` to the SPA.
- Errors are JSON with a code and a safe message; stack traces and exception messages are never returned
  (`server.error.include-*: never`).
- Actuator exposes only `health` and `info`, without details.
- CORS: `CORS_ALLOWED_ORIGINS` (default `http://localhost:5181`) and `CORS_ALLOWED_ORIGIN_PATTERNS` (default
  `chrome-extension://*`); credentials allowed; headers limited to `Authorization`, `Content-Type`, `X-Requested-With`,
  `X-Momentum-Token`.
- Input validation on every request DTO (Bean Validation) plus `CHECK` constraints in the database.
- SQL uses bind parameters throughout.

## Rate limits

In-memory token buckets per route and client IP (`security/RateLimitFilter`), per minute, POST only:

| Route | Limit |
|---|---|
| `/api/v1/auth/login` | 10 |
| `/api/v1/auth/register` | 5 |
| `/api/v1/auth/forgot-password` | 3 |
| `/api/v1/auth/refresh` | 30 |
| `/api/v1/coach/chat` | 20 |

Exceeding a limit returns 429 with `Retry-After: 60`. Configurable under `app.rate-limit`.

## Extension token

Personal access tokens (`mx_...`, scope `EXTENSION`, max 5 active) work only on four `/api/v1/extension/*` endpoints. Details
in [BROWSER_EXTENSION_SETUP.md](BROWSER_EXTENSION_SETUP.md).

## Not done yet (known gaps)

| Gap | Today | Plan |
|---|---|---|
| Email delivery | Not wired. In `dev` the password-reset and verify-email links are written to the backend log; in other profiles only "token issued" is logged - users cannot receive the link. | Add an SMTP / transactional-mail adapter before any public launch. |
| Two-factor authentication | None. | TOTP + recovery codes. |
| Rate limiter | Single node, in memory, keyed by the remote address. Behind a reverse proxy (including the Docker nginx) all clients share the proxy's address unless forwarded headers are configured. | Shared store (e.g. Redis) and trusted-proxy handling. |
| Account lockout | Only rate limiting; no per-account lockout. | Progressive delays per account. |
| Content-Security-Policy / HSTS | API: `default-src 'none'; frame-ancestors 'none'` on `/api/**` and HSTS (1 year, subdomains) on HTTPS requests (SecurityConfig). SPA: strict page CSP (inline theme script allowed by SHA-256 only, Google Fonts), HSTS, Permissions-Policy in `frontend/security-headers.conf`; `csp.test.ts` keeps the hash in sync. | Serve over HTTPS; if fonts are self-hosted, drop the Google origins. |
| Encryption at rest | Relies on the database/disk. | Consider column encryption for journal text. |
| Time-based purge of notifications, expired sessions and tokens | None (removed with the account). | Housekeeping job. |
| Payments | No provider integrated; plans are set by an admin. | See [BUSINESS_STRATEGY.md](BUSINESS_STRATEGY.md). |

## Data policy

- **We never sell personal data** and never use it for advertising.
- No third-party analytics or trackers are included in the app.
- Personal records are used only to show you your own progress and to compute your own coach recommendations.
- If an operator connects a hosted AI provider, only the limited facts listed in [AI_SETUP.md](AI_SETUP.md) are sent, and only
  for users who are entitled and have AI switched on.
- The product measures progress in real life, not time spent in the app (see [PRODUCT_DECISIONS.md](PRODUCT_DECISIONS.md)).
