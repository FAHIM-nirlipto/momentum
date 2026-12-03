# MOMENTUM - Windows Setup (step by step)

For Windows 10 or 11. Two routes:

- **Route A - no admin rights, no Docker.** Everything portable, in your user folder. Recommended for a work PC.
- **Route B - Docker Desktop.** PostgreSQL (or the whole stack) in containers.

Both end with the same `start.bat` / `stop.bat` routine. General reference: [LOCAL_SETUP.md](LOCAL_SETUP.md).

> Important: the scripts pick the database by checking whether a `docker` command exists. If Docker is installed, they
> **always** use the Docker `db` container, even if you set up the portable PostgreSQL earlier. Do not mix the two on the
> same port (5434).

---

## Route A - portable, no admin rights

### 1. Get the code

Put the repository somewhere you own, e.g. `F:\momentum` or `C:\Users\<you>\momentum`. Paths with spaces work, but a short
path is easier.

### 2. Portable JDK 21

1. Download the **Windows x64 JDK 21 .zip** (not the .msi) from Eclipse Temurin (adoptium.net).
2. Extract it so that this file exists: `%USERPROFILE%\tools\jdk-21.0.13+9\bin\java.exe`.
   - `scripts\common.ps1` looks exactly there (and at `JAVA_HOME`). If your folder has another name, either rename it, or set
     a user environment variable `JAVA_HOME` to it (Start > "Edit environment variables for your account" - no admin needed).

### 3. Portable Maven 3.9

1. Download the Apache Maven **binary zip** (3.9.x) from maven.apache.org.
2. Extract it to `%USERPROFILE%\tools\apache-maven-3.9.9` (so `bin\mvn.cmd` is inside). Other versions: add their `bin`
   folder to your user `PATH` instead.

### 4. Node.js 20+

1. Download the **Windows x64 .zip** of Node.js LTS from nodejs.org (the .zip needs no admin rights).
2. Extract it, e.g. to `%USERPROFILE%\tools\node`.
3. Add that folder to your **user** `PATH` (Start > "Edit environment variables for your account" > Path > New).
4. Open a **new** terminal and check: `node --version` and `npm --version`.

`setup.bat` checks `java`, `mvn` and `node` on `PATH` (after `common.ps1` added the portable JDK/Maven).

### 5. PostgreSQL 17 (automatic)

Nothing to do by hand. `setup.bat` runs `scripts\pg-local.ps1 init`, which:

1. Looks for PostgreSQL binaries in `PG_HOME`, then `%USERPROFILE%\tools\pg17\pgsql`, then `<repo>\.tools\pgsql`.
2. If none are found, downloads the official EDB PostgreSQL 17.6 Windows binaries zip (about 330 MB) into `<repo>\.tools\pgsql`.
3. Creates the data folder `.local\pgdata` (superuser `postgres`, password = `DB_PASSWORD`, default `momentum_local`).
4. Starts the server on port 5434 and creates role `momentum` (password `momentum_local`) and database `momentum`.

Already have the binaries? Put them in `%USERPROFILE%\tools\pg17\pgsql` (so `bin\pg_ctl.exe` exists) to skip the download.

### 6. Run setup

Double-click **`setup.bat`** in the repository root (or run it from a terminal). Expect 3-10 minutes on the first run (Maven
and npm download dependencies). It finishes with "Setup complete".

If something fails, the window stays open (`pause`) so you can read the message. See [TROUBLESHOOTING.md](TROUBLESHOOTING.md).

### 7. Start

Double-click **`start.bat`**. When you see "MOMENTUM is running", open http://localhost:5181 and sign in with `demo` /
`Momentum2026`.

The first start takes longer: Flyway creates the schema, the skill catalog is loaded and the demo history is generated.

### 8. Stop

Double-click **`stop.bat`**. It stops the frontend (5181), the backend (8096) and PostgreSQL.

---

## Route B - with Docker Desktop

### Database in Docker, app on Windows

1. Install Docker Desktop and start it.
2. Install JDK 21, Maven 3.9 and Node 20+ (portable as in Route A steps 2-4, or with installers).
3. Run `setup.bat`. Because `docker` is found, step 3 runs `docker compose up -d db` (image `postgres:17`, port
   `5434 -> 5432`, data in the Docker volume `pgdata`, user/db `momentum`, password `momentum_local`).
4. `start.bat` / `stop.bat` as above (`stop.bat` runs `docker compose stop db`).

`reset-database.bat` is written for the portable PostgreSQL (it calls `pg_dump`/`psql` from the portable binaries). With Docker,
reset with `docker compose down -v` (deletes the volume) and start again.

### Whole stack in Docker

1. Copy `.env.example` to `.env`.
2. Set `JWT_SECRET` to at least 32 random bytes, for example in PowerShell:
   `$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)`
3. `docker compose up -d --build`
4. Open http://localhost:5181. This runs the `prod` profile: **no demo accounts** - register a new account. (Set
   `SPRING_PROFILES_ACTIVE=dev` in `.env` for demo accounts locally.)

---

## What each .bat does

Every `.bat` is a thin wrapper: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\<name>.ps1`. The execution policy
is bypassed only for that one call - you do not need to change any system setting.

| File | Script | Summary |
|---|---|---|
| `setup.bat` | `scripts\setup.ps1` | Check tools, prepare PostgreSQL, build backend jar, `npm install`, `npm run build`. |
| `start.bat` | `scripts\start.ps1` | Start DB, backend (`java -Xmx768m -jar ...`, hidden), frontend (`npx vite --port 5181 --strictPort`, hidden); wait for health; print URLs. Already-running parts are left alone. |
| `stop.bat` | `scripts\stop.ps1` | Stop processes listening on 5181 and 8096; stop PostgreSQL / the Docker `db`. |
| `test.bat` | `scripts\test.ps1` | `mvn -q test` (65 backend tests on an embedded PostgreSQL) + `npx vitest run`; prints a summary line per test class. |
| `reset-database.bat` | `scripts\reset-database.ps1` | Type `YES` to confirm; stop app; `pg_dump` to `backups\momentum-before-reset-<timestamp>.sql`; drop + recreate DB. |

Helper scripts (run with `powershell -ExecutionPolicy Bypass -File ...`):

- `scripts\pg-local.ps1 install|init|start|stop|status|psql`
- `scripts\common.ps1` - shared settings (reads `.env`, defaults, portable JDK/Maven on `PATH`); dot-source it: `. scripts\common.ps1`.

## Where things are

| Path | Content |
|---|---|
| `.local\logs\backend.log`, `backend.err.log` | Backend output (Spring Boot log; in dev also the password-reset / email-verify links). |
| `.local\logs\frontend.log` | Vite dev server output. |
| `.local\postgres.log` | PostgreSQL server log. |
| `.local\pgdata\` | Portable PostgreSQL data directory. |
| `.tools\pgsql\` | Downloaded PostgreSQL binaries (if no existing install was found). |
| `backups\` | Dumps written by `reset-database.bat`. |
| `.env` | Your local overrides (never commit it). |

`.local\`, `.tools\`, `backups\` and `.env` are git-ignored.
