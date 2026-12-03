#!/usr/bin/env bash
# One-time setup (Linux/macOS): checks tools, starts PostgreSQL, builds backend and frontend.
# The schema, skill catalog and dev demo accounts are created when the backend first starts.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a

step() { printf '\n[%s] %s\n' "$1" "$2"; }
fail() { echo "  X $1" >&2; exit 1; }
ok() { echo "  OK $1"; }

step 1 'Java 21 and Maven'
command -v java >/dev/null || fail 'Java not found. Install JDK 21.'
java -version 2>&1 | head -1 | grep -q '"21' || fail "Java 21 is required, found: $(java -version 2>&1 | head -1)"
command -v mvn >/dev/null || fail 'Maven 3.9+ not found.'
ok "$(java -version 2>&1 | head -1)"

step 2 'Node.js'
command -v node >/dev/null || fail 'Node.js 20+ not found.'
ok "Node $(node --version)"

step 3 'PostgreSQL 17'
if command -v docker >/dev/null; then
  docker compose up -d db || fail 'docker compose up failed.'
  ok "Database container on port ${DB_PORT:-5434}"
else
  command -v pg_isready >/dev/null && pg_isready -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5434}" >/dev/null \
    || fail "No Docker and no PostgreSQL answering on ${DB_HOST:-localhost}:${DB_PORT:-5434}. See LOCAL_SETUP.md."
  ok "Local PostgreSQL on port ${DB_PORT:-5434} (database '${DB_NAME:-momentum}' must exist)"
fi

step 4 'Build the backend'
(cd backend && mvn -q -DskipTests package) || fail 'Backend build failed.'
ok 'backend/target/momentum-backend-0.1.0-SNAPSHOT.jar'

step 5 'Install and build the frontend'
(cd frontend && npm install --no-audit --no-fund && npm run build) || fail 'Frontend build failed.'
ok 'frontend/dist'

printf '\nSetup complete. Run ./scripts/start.sh - the first start creates the schema and demo accounts.\n'
