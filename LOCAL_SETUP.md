# MOMENTUM - Local Setup

How to run MOMENTUM on your own computer. For a click-by-click Windows walkthrough (no admin rights, no Docker) see
[WINDOWS_SETUP.md](WINDOWS_SETUP.md). Database details: [DATABASE_SETUP.md](DATABASE_SETUP.md). Problems:
[TROUBLESHOOTING.md](TROUBLESHOOTING.md).

## What you get

| Part | Technology | Port / location |
|---|---|---|
| Backend API | Spring Boot 3.5 (Java 21), Flyway, PostgreSQL driver | `http://localhost:8096` (`PORT` / `BACKEND_PORT`) |
| Web app | React 18 + Vite 5 + Tailwind v4 | `http://localhost:5181` (`FRONTEND_PORT`) |
| Database | PostgreSQL 17 (portable or Docker) | `localhost:5434` (`DB_PORT`) |
| Browser extension | Chrome/Edge Manifest V3 | `extension/` (see [BROWSER_EXTENSION_SETUP.md](BROWSER_EXTENSION_SETUP.md)) |

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| JDK | 21 (exactly; `setup` checks for `"21`) | Any distribution, e.g. Eclipse Temurin. `java` must be on `PATH`, or `JAVA_HOME` set, or a portable JDK at `%USERPROFILE%\tools\jdk-21.0.13+9` (auto-detected by `scripts\common.ps1`). |
| Maven | 3.9+ | On `PATH`, or portable at `%USERPROFILE%\tools\apache-maven-3.9.9` (auto-detected). |
| Node.js | 20+ (npm included) | On `PATH`. The Docker frontend image uses Node 20. |
| PostgreSQL | 17 | Nothing to install on Windows: `scripts\pg-local.ps1` uses portable binaries. Or Docker. |
| Docker Desktop | optional | If the `docker` command exists, the scripts use the `db` service from `docker-compose.yml` instead of the portable PostgreSQL. |

## First-time setup

Windows (double-click or run in a terminal at the repo root):

```bat
setup.bat
```

`scripts\setup.ps1` does, in order:

1. Checks Java 21 and Maven.
2. Checks Node.js.
3. Prepares PostgreSQL: `docker compose up -d db` if Docker is on `PATH`, otherwise `scripts\pg-local.ps1 init` + `start`
   (portable PostgreSQL 17, data in `.local\pgdata`).
4. Builds the backend: `mvn -q -DskipTests package` -> `backend\target\momentum-backend-0.1.0-SNAPSHOT.jar`.
5. `npm install` in `frontend\`.
6. `npm run build` in `frontend\` (type-check + production build into `frontend\dist`).

The schema (Flyway V1-V6), the 16 skill-roadmap templates and the demo accounts are created the first time the backend starts.

Optional: copy `.env.example` to `.env` to change ports, passwords or the AI provider. The scripts and Docker Compose read it;
values already set in the environment win.

## Daily use

| Command | What it does |
|---|---|
| `start.bat` | Starts the database, the backend jar (hidden window, `-Xmx768m`) and the Vite dev server; waits until `/actuator/health` is `UP` (up to 5 min) and port 5181 listens (up to 60 s); prints the URLs and demo logins. |
| `stop.bat` | Kills whatever listens on 5181 and 8096, then stops PostgreSQL (`pg_ctl stop -m fast`) or the Docker `db` container. |
| `test.bat` | Runs all backend tests (`mvn -q test`, embedded PostgreSQL - no running database needed) and the frontend tests (`npx vitest run`). |
| `reset-database.bat` | **Destructive.** Asks you to type `YES`, stops the app, writes a `pg_dump` to `backups\`, drops and recreates the `momentum` database. Next `start.bat` re-creates schema and demo data. Works with the portable PostgreSQL. |

Logs: `.local\logs\backend.log`, `.local\logs\backend.err.log`, `.local\logs\frontend.log`; PostgreSQL: `.local\postgres.log`.

## URLs

| What | URL |
|---|---|
| App | http://localhost:5181 |
| API base | http://localhost:8096/api/v1 |
| OpenAPI / Swagger UI | http://localhost:8096/swagger-ui.html (JSON: `/v3/api-docs`) |
| Health | http://localhost:8096/actuator/health |
| Public system status | http://localhost:8096/api/v1/system/status |

In dev the frontend calls `/api/...` on its own origin; Vite proxies it to the backend (`MOMENTUM_BACKEND_URL`, default
`http://localhost:8096`). This keeps the `SameSite=Strict` refresh cookie working.

## Demo accounts (dev profile only)

Created by `DevDataSeeder` when `app.seed.enabled=true` (default in the `dev` profile, `SEED_ENABLED` to override).
Password for all three: **`Momentum2026`**. Emails are `<username>@momentum.local`.

| Username | What it is |
|---|---|
| `demo` | Onboarded learner with about three weeks of clearly-demo history (goals, tasks, habits, focus sessions, journal, a Java learning path) and the **Premium** plan. |
| `newbie` | Fresh account; starts in onboarding. |
| `admin` | Administrator (admin dashboard at `/admin`). |

The `prod` profile never creates these accounts.

## Developer mode (hot reload)

Start the database first (`scripts\pg-local.ps1 start`, or `docker compose up -d db`), then in two PowerShell windows:

```powershell
# backend (dev profile is the default)
. scripts\common.ps1; cd backend; mvn spring-boot:run
```

```powershell
# frontend (port 5181, proxies /api to 8096)
cd frontend; npx vite
```

`. scripts\common.ps1` loads `.env` and puts the portable JDK/Maven on `PATH` for that window.

Useful one-liners:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\pg-local.ps1 status   # is PostgreSQL running?
powershell -ExecutionPolicy Bypass -File scripts\pg-local.ps1 psql     # SQL shell as user momentum
cd backend; mvn test                                                    # backend tests only
cd frontend; npx vitest run                                             # frontend tests only
```

## Linux / macOS

Equivalent scripts live in `scripts/*.sh`:

```bash
./scripts/setup.sh           # checks Java 21, Maven, Node; DB via Docker or an already running PostgreSQL; builds
./scripts/start.sh           # docker compose up -d db (if Docker), backend jar, Vite dev server
./scripts/stop.sh            # pkill backend + vite, docker compose stop db
./scripts/test.sh            # backend + frontend tests
./scripts/reset-database.sh  # drop + recreate the database (needs psql and the postgres superuser)
```

Without Docker, `setup.sh` expects a PostgreSQL 17 you installed yourself, answering on `DB_HOST:DB_PORT` (default
`localhost:5434`), with a role `momentum` / `momentum_local` owning a database `momentum` (see
[DATABASE_SETUP.md](DATABASE_SETUP.md)). There is no portable-PostgreSQL helper for Linux/macOS.

## Docker only (whole stack)

```bash
cp .env.example .env      # then set JWT_SECRET to 32+ random bytes
docker compose up -d --build
```

Opens on http://localhost:5181 (nginx serving the built SPA and proxying `/api` to the backend). The backend runs with the
`prod` profile: no demo accounts, and it refuses to start without a real `JWT_SECRET`. Use `SPRING_PROFILES_ACTIVE=dev` in
`.env` if you want the demo accounts in a local container.
