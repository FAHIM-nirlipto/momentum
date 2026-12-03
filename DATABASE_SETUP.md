# MOMENTUM - Database Setup

PostgreSQL is the only supported database (PostgreSQL 15+ syntax; 17 is what the scripts and Docker use). The schema is owned
by Flyway; Hibernate never changes it (`ddl-auto: none`).

## Options

| Option | How | Data lives in |
|---|---|---|
| Portable PostgreSQL 17 (Windows, no admin, no Docker) | `scripts\pg-local.ps1 init` (done by `setup.bat`) | `.local\pgdata` |
| Docker | `docker compose up -d db` (image `postgres:17`) | Docker volume `pgdata` |
| Your own server / managed PostgreSQL | Create role + database, set `DB_*` variables | wherever it runs |

### Portable PostgreSQL (`scripts\pg-local.ps1`)

| Command | Effect |
|---|---|
| `install` | Finds binaries in `PG_HOME`, `%USERPROFILE%\tools\pg17\pgsql` or `<repo>\.tools\pgsql`; otherwise downloads the EDB PostgreSQL 17.6 Windows zip into `<repo>\.tools\pgsql`. |
| `init` | `install`, then `initdb` into `.local\pgdata` (UTF8, locale C, scram-sha-256, superuser `postgres` with password `DB_PASSWORD`), start, `CREATE ROLE momentum`, `CREATE DATABASE momentum OWNER momentum`. Skipped if already initialised. |
| `start` / `stop` / `status` | `pg_ctl` on port `DB_PORT` (default 5434); log in `.local\postgres.log`. |
| `psql` | Opens `psql` as `momentum` on the `momentum` database. |

Run with `powershell -ExecutionPolicy Bypass -File scripts\pg-local.ps1 <command>`.

### Your own PostgreSQL

```sql
CREATE ROLE momentum LOGIN PASSWORD 'choose-a-password';
CREATE DATABASE momentum OWNER momentum ENCODING 'UTF8';
```

Then set `DB_URL` (or `DB_HOST`/`DB_PORT`/`DB_NAME`), `DB_USERNAME`, `DB_PASSWORD`. The application role owns the schema
(Flyway creates the tables on first start), so no extra grants are needed.

## Connection settings

From `backend/src/main/resources/application.yml` (environment variables override the defaults):

| Setting | Variable | Default |
|---|---|---|
| JDBC URL | `DB_URL` | `jdbc:postgresql://${DB_HOST}:${DB_PORT}/${DB_NAME}` |
| Host | `DB_HOST` | `localhost` |
| Port | `DB_PORT` | `5434` (Docker maps `5434 -> 5432`) |
| Database | `DB_NAME` | `momentum` |
| User | `DB_USERNAME` | `momentum` |
| Password | `DB_PASSWORD` | `momentum_local` (local only - change it anywhere else) |
| Superuser (portable only) | - | `postgres`, same password as `DB_PASSWORD` |

Hibernate writes timestamps in UTC (`hibernate.jdbc.time_zone: UTC`); all instants are `TIMESTAMPTZ`.

## Flyway migrations

Location `classpath:db/migration`, `validate-on-migrate: true`. Applied automatically at backend start-up.

| Version | File | Contents |
|---|---|---|
| V1 | `V1__identity.sql` | `users`, `user_roles`, `user_sessions` (refresh-token families), `account_tokens` (password reset / email verify), `user_profiles`, `user_settings` (preferences + tracking switches), `user_onboarding`, `notification_preferences`, `notifications`, `notification_delivery_logs`, `push_subscriptions`, `audit_logs`. |
| V2 | `V2__goals_planning.sql` | `goals` (one table for VISION -> WEEKLY), `goal_milestones`, `goal_dependencies`, `goal_reviews`, `activity_categories` (13 system rows seeded), `tasks`, `daily_plans`, `time_blocks`. |
| V3 | `V3__focus_distraction.sql` | `focus_sessions`, `distraction_categories` (12 rows seeded), `distraction_events`, `distraction_items` (personal block/awareness list), `focus_schedules`, `access_overrides`, `site_usage` (opt-in extension usage). |
| V4 | `V4__habits_behavior.sql` | `habits` (BUILD / REDUCE), `habit_logs`, `behavior_plans`, `behavior_triggers`, `replacement_behaviors`, `behavior_events` (urges and slips). |
| V5 | `V5__time_learning.sql` | `time_entries`, `time_audits`, `skill_tracks` (catalog), `learning_paths`, `learning_modules`, `learning_items`, `learning_sessions`, `assessments`. |
| V6 | `V6__reflection_coach_growth.sql` | `journal_entries`, `weekly_reviews`, `ai_conversations`, `ai_messages`, `ai_recommendations`, `experiments`, `xp_events`, `achievements` (15 rows seeded), `user_achievements`, `accountability_groups`, `group_members`, `group_posts`, `challenges`, `challenge_participants`, `subscriptions`, `api_tokens`. |

**Never edit an applied migration** - Flyway validates checksums and the backend will refuse to start. Add a new
`V7__description.sql` instead. On a local database you can recover with `reset-database.bat` (see
[TROUBLESHOOTING.md](TROUBLESHOOTING.md)).

## Main tables by module

| Module | Tables |
|---|---|
| Identity / user | `users`, `user_roles`, `user_sessions`, `account_tokens`, `user_profiles`, `user_settings`, `user_onboarding` |
| Notifications | `notification_preferences`, `notifications`, `notification_delivery_logs`, `push_subscriptions` |
| Audit | `audit_logs` |
| Goals | `goals`, `goal_milestones`, `goal_dependencies`, `goal_reviews` |
| Planning | `tasks`, `daily_plans`, `time_blocks` |
| Focus | `focus_sessions` |
| Distraction | `distraction_categories`, `distraction_events`, `distraction_items`, `focus_schedules`, `access_overrides`, `site_usage`, `api_tokens` |
| Habits / behaviour | `habits`, `habit_logs`, `behavior_plans`, `behavior_triggers`, `replacement_behaviors`, `behavior_events` |
| Time | `activity_categories`, `time_entries`, `time_audits` |
| Academy | `skill_tracks`, `learning_paths`, `learning_modules`, `learning_items`, `learning_sessions`, `assessments` |
| Reflection | `journal_entries`, `weekly_reviews` |
| Coach | `ai_conversations`, `ai_messages`, `ai_recommendations`, `experiments` |
| Growth | `xp_events`, `achievements`, `user_achievements` |
| Social | `accountability_groups`, `group_members`, `group_posts`, `challenges`, `challenge_participants` |
| Billing | `subscriptions` |

Conventions:

- Primary keys of user-owned rows are application-generated UUID strings (`VARCHAR(36)`).
- `*_minute` columns are minutes after **local** midnight (0..1439) in the user's IANA time zone (`user_settings.timezone`).
  `local_date` columns store the user's local day so daily reports do not shift with the server time zone.
- `days_mask`: bit 0 = Monday ... bit 6 = Sunday.
- Status/enum values are `VARCHAR` + `CHECK` constraints (no PostgreSQL enum types), so adding a value is a simple migration.

## Constraints and indexes worth knowing

| Rule | Implemented by |
|---|---|
| Every user-owned table cascades when the user is deleted | `REFERENCES users (id) ON DELETE CASCADE` on all of them |
| One live (running or paused) focus session per user | partial unique index `uk_focus_live ON focus_sessions (user_id) WHERE status IN ('RUNNING','PAUSED')` |
| One running time-tracking timer per user | `uk_time_running ON time_entries (user_id) WHERE ended_at IS NULL` |
| A focus session is mirrored into time tracking at most once | `uk_time_focus ON time_entries (focus_session_id)` |
| One evening review per day | `uk_journal_daily ON journal_entries (user_id, entry_date) WHERE kind = 'DAILY_REVIEW'` |
| One habit log per habit per day | `uk_habit_logs (habit_id, log_date)` |
| One daily plan per day; one weekly review per week | `uk_daily_plans`, `uk_weekly_reviews` |
| Reminders created at most once (even with several scheduler nodes) | `notifications.dedupe_key UNIQUE` |
| XP at most once per real action, never farmed | `uk_xp (user_id, kind, ref_id)`, `CHECK (xp BETWEEN 1 AND 200)` |
| A recommendation is offered once (no nagging) | `uk_ai_rec (user_id, dedupe_key)` |
| Timer sessions 1 min - 8 h; open sessions have no planned length | `ck_focus_planned` |
| Pause state is consistent | `ck_focus_paused`: `status = 'PAUSED'` iff `paused_at IS NOT NULL` |
| Time entries at most 24 h and end after start | `ck_time_range`, `ck_time_max` |
| Learning resource links are real URLs | `ck_litem_url` (`^https?://`); catalog files must use `https://` |
| Group challenges at most 92 days; groups 2-20 members | `ck_chal_dates`, `ck_group_max` |
| Only token hashes are stored | `user_sessions.token_hash`, `account_tokens.token_hash`, `api_tokens.token_hash` (SHA-256, unique) |

Overlap rules (time blocks, time entries) and goal-dependency cycles are enforced in the services, not in SQL.

## Startup data

- `skill_tracks`: loaded at every start by `academy.CatalogLoader` from the 16 JSON files in
  `backend/src/main/resources/academy/`. Idempotent: a track is only rewritten when the file's SHA-256 changed; invalid files are
  skipped with a warning.
- Demo accounts and demo history: `config.DevDataSeeder`, only when `app.seed.enabled=true` (dev profile).

## Backups and reset

- **Backup (portable):**
  `& .tools\pgsql\bin\pg_dump.exe -h localhost -p 5434 -U momentum -f backups\momentum.sql momentum`
  (use your binaries folder if different; password via `$env:PGPASSWORD`).
- **Backup (Docker):** `docker compose exec db pg_dump -U momentum momentum > backups/momentum.sql`
- **Restore** into an empty database: `psql -h localhost -p 5434 -U momentum -d momentum -f backups\momentum.sql`
- **Reset (portable, local only):** `reset-database.bat` - confirms with `YES`, dumps to `backups\` first, then drops and
  recreates the database. **Reset (Docker):** `docker compose down -v` then `docker compose up -d db`.

Users can also export their own data as JSON from the app (`GET /api/v1/users/me/export`), see
[PRIVACY_AND_SECURITY.md](PRIVACY_AND_SECURITY.md).

## Retention and deletion

| Data | Rule |
|---|---|
| AI coach conversations | Kept only if the user's `ai_history_enabled` is on (default on). `CoachService.applyRetention()` runs every 6 hours and deletes conversations older than the user's `ai_retention_days` (default 90; `0` = keep). Users can delete one or all conversations at any time. |
| "Erase my records" | Deletes every row in the private tables listed in `user.service.PersonalData.TABLES`, keeps the account. Requires the password. |
| "Delete account" | `DELETE FROM users WHERE id = ?` - everything else goes via `ON DELETE CASCADE`. Requires the password. Groups the user owns are deleted with them. |
| Audit log | Kept; never contains private content (only event kind, actor id, target id, short details such as a plan name). |
| Notifications, sessions, tokens | Deleted with the account; there is no separate time-based purge yet. |

`SecurityPrivacyIntegrationTest.everyTableWithAUserIdIsCoveredByExportAndErase` fails when a new table with a `user_id`
column is not added to `PersonalData` - keep that list in sync when you add a migration.
