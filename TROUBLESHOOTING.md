# MOMENTUM - Troubleshooting

First look at the logs:

| Log | Path |
|---|---|
| Backend | `.local\logs\backend.log` (and `backend.err.log`) |
| Frontend (Vite) | `.local\logs\frontend.log` |
| PostgreSQL (portable) | `.local\postgres.log` |
| PostgreSQL (Docker) | `docker compose logs db` |

## Port already in use (8096 / 5181 / 5434)

Symptoms: "Port 5181 is already in use", backend log `Web server failed to start. Port 8096 was already in use`, or
PostgreSQL fails to bind 5434.

Find the owner:

```powershell
Get-NetTCPConnection -LocalPort 8096 -State Listen | Select-Object OwningProcess
Get-Process -Id <pid>
```

- If it is an old MOMENTUM process, run `stop.bat` (it kills whatever listens on 5181 and 8096).
- 5434 used by a Docker container *and* the portable PostgreSQL: pick one. The scripts use Docker whenever `docker` is on
  `PATH`; stop the other one (`scripts\pg-local.ps1 stop` or `docker compose stop db`).
- To use other ports, set them in `.env`. Note the variable names:
  - database: `DB_PORT` (scripts, backend and Docker all read it);
  - frontend: `FRONTEND_PORT` (scripts pass `--port` to Vite);
  - backend: the server itself reads **`PORT`**; the scripts' health check reads **`BACKEND_PORT`** - set **both**, and set
    `MOMENTUM_BACKEND_URL=http://localhost:<port>` so the Vite proxy follows. The extension's Server URL must change too.

## PostgreSQL won't start (portable)

`start.bat` stops with `pg_ctl start failed - see ...\.local\postgres.log`. Read that file:

| Message in `postgres.log` | Fix |
|---|---|
| `lock file "postmaster.pid" already exists` | Usually after a crash or forced shutdown. Make sure no `postgres.exe` is running (Task Manager), then delete `.local\pgdata\postmaster.pid` and start again. |
| `could not bind IPv4 address ... port 5434` | Another server uses the port - see above. |
| `database files are incompatible with server` | The data folder was created by a different major version. Use PostgreSQL 17 binaries, or move `.local\pgdata` away and run `scripts\pg-local.ps1 init`. |
| Nothing in the log; "binaries not found" | Run `powershell -ExecutionPolicy Bypass -File scripts\pg-local.ps1 install` (downloads ~330 MB) or put binaries in `%USERPROFILE%\tools\pg17\pgsql`. |

Check status: `powershell -ExecutionPolicy Bypass -File scripts\pg-local.ps1 status`.

## Flyway checksum / validation error

Backend log: `Validate failed: Migrations have failed validation` ... `checksum mismatch for migration version N`.

Cause: an already-applied file in `db/migration` was edited. Flyway validates on start (`validate-on-migrate: true`).

- **Fix the code:** revert the edit and put the change in a new `V7__...sql` (never edit applied migrations).
- **Local data you don't need:** `reset-database.bat` (dumps to `backups\` first, then recreates the DB; schema and demo data
  are rebuilt on the next start). With Docker: `docker compose down -v`.

## JWT_SECRET errors

| Message | Cause / fix |
|---|---|
| `JWT_SECRET must be set and at least 32 bytes long` | Not running with the `dev` profile and no secret set. Set `JWT_SECRET` (32+ random bytes) in the environment or `.env`. |
| `JWT_SECRET is still a development default; refusing to start` | The `prod` profile (or a non-dev profile) is active with a dev-looking secret (`dev-only...`, `test-only...`, `...change-me...`). Generate a real one. |
| `docker compose`: `set JWT_SECRET in .env (at least 32 random bytes)` | Compose requires it for the full stack. |

Generate a secret in PowerShell:
`$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)`

## `setup.bat` fails on tools

| Message | Fix |
|---|---|
| `Java not found` / `Java 21 is required, found: ...` | Install JDK 21, or extract a portable JDK to `%USERPROFILE%\tools\jdk-21.0.13+9`, or set `JAVA_HOME`. A newer JDK (e.g. 25) is rejected by the check. |
| `Maven 3.9+ not found on PATH.` | Portable Maven at `%USERPROFILE%\tools\apache-maven-3.9.9`, or add Maven's `bin` to your user `PATH`. |
| `Node.js 20+ not found.` | Install Node (the .zip works without admin) and add it to `PATH`; open a new terminal. |
| `Backend build failed` | Read the Maven output above it. Behind a proxy, configure Maven's `settings.xml` proxy. |

## npm install warnings (esbuild etc.)

`npm install` may print `deprecated` warnings and runs esbuild's install script (Vite's bundler). Warnings are harmless when
the step ends with `OK frontend/node_modules`.

If it fails around esbuild (e.g. antivirus blocked `esbuild.exe`, or scripts are disabled with `ignore-scripts`):

```powershell
cd frontend
Remove-Item -Recurse -Force node_modules
npm install --no-audit --no-fund
```

Do not run `npm install --ignore-scripts`; esbuild needs its install step. If antivirus quarantines `esbuild.exe`, allow the
`frontend\node_modules` folder.

## The app says "Can't reach the server. Check your connection."

The web app could not get any response from `/api`.

1. Is the backend up? Open http://localhost:8096/actuator/health - it must say `UP`.
2. If not, read `.local\logs\backend.log` (database down, port taken, Flyway error, JWT secret...). Then `start.bat`.
3. Vite proxies `/api` to `MOMENTUM_BACKEND_URL` (default `http://localhost:8096`). If you moved the backend, set it.
4. First start can take a few minutes (schema + demo history); `start.bat` waits up to 5 minutes.

"Too many attempts. Please wait a minute" = rate limit (429); wait 60 seconds.

## Demo accounts don't work

- They exist only with the `dev` profile (default for `start.bat`). The Docker full stack uses `prod` - register instead, or
  set `SPRING_PROFILES_ACTIVE=dev`.
- Password is `Momentum2026` (capital M). Username `demo`, `newbie` or `admin`.
- If someone changed the demo password, `reset-database.bat` recreates the accounts.

## Password-reset / verification email never arrives

Email delivery is not implemented. In dev the link is in `.local\logs\backend.log` (search for `DEV PASSWORD_RESET link` or
`DEV EMAIL_VERIFY link`).

## Extension: "The token was rejected (revoked or mistyped)."

- Create a new token in the app (Distractions > Browser extension) and paste the full `mx_...` value.
- The Server URL must be the **backend** (`http://localhost:8096`), not the web app (5181).
- Revoked tokens and tokens of suspended/deactivated accounts are rejected.
- The token only works for `/api/v1/extension/*` - that is expected.

"Could not reach the server" in the popup: backend not running, wrong URL, or (non-localhost server) host permission not
granted. See [BROWSER_EXTENSION_SETUP.md](BROWSER_EXTENSION_SETUP.md).

## AI provider unreachable

Nothing breaks: the gateway falls back to the rules coach and pauses AI calls for 120 seconds. The backend log shows
`AI provider OLLAMA failed (ResourceAccessException); falling back to the rules-based coach`.

- Ollama running? `ollama list`; the model pulled? `ollama pull llama3.1:8b`.
- `AI_BASE_URL` without `/v1` or `/api`. From Docker use `http://host.docker.internal:11434`.
- Slow CPU: raise `AI_TIMEOUT_SECONDS`.
- `GET /api/v1/coach/status` shows `configured`, `available`, `lastError`, `entitled`, `userEnabled`, `mode`. If `mode` is
  `RULES` while AI is configured: the user is on the Free plan or switched AI off. See [AI_SETUP.md](AI_SETUP.md).

## Tests

- **Backend tests need no database.** `test.bat` / `mvn test` start an embedded PostgreSQL (zonky) once per test run and apply
  the real migrations. Your local database can be stopped.
- The first run downloads the embedded PostgreSQL artifact through Maven; on a locked-down PC antivirus can slow or block the
  extracted binaries in the temp folder.
- Results: `backend\target\surefire-reports\*.txt`. Expected: 65 backend tests in 11 classes.
- `test.bat` also runs the frontend tests (`npx vitest run`); it needs `npm install` first.

## PowerShell execution policy

The `.bat` files already run PowerShell with `-ExecutionPolicy Bypass` for that one call - no setting to change.

If you run scripts yourself and see "running scripts is disabled on this system":

```powershell
Set-ExecutionPolicy -Scope Process Bypass      # this window only
. scripts\common.ps1
```

or run a script as `powershell -ExecutionPolicy Bypass -File scripts\start.ps1`. No admin rights needed for either.

## `start.ps1` "hangs" when its output is piped or captured

Running for example `scripts\start.ps1 | Out-File x.txt`, `| Select-Object ...`, or capturing it from another tool can block
forever: the backend, Vite and PostgreSQL child processes inherit the output handle, so the pipe never closes. Run
`start.bat` (or `start.ps1`) **without** piping or redirecting, and read the log files in `.local\logs` instead.
`pg-local.ps1` already works around this for `pg_ctl` by starting it detached.

## Still stuck

- `.local\logs\backend.log` - the first `ERROR` / `Caused by:` line usually names the problem.
- Start from scratch locally: `stop.bat`, `reset-database.bat`, `setup.bat`, `start.bat`.
