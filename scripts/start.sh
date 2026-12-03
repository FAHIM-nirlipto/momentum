#!/usr/bin/env bash
# Linux/macOS: database (Docker if available), backend jar (8096) and Vite dev server (5181) in the background.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
BACKEND_PORT=${BACKEND_PORT:-8096}
FRONTEND_PORT=${FRONTEND_PORT:-5181}
JAR=backend/target/momentum-backend-0.1.0-SNAPSHOT.jar
mkdir -p .local/logs

if command -v docker >/dev/null; then docker compose up -d db; fi

if curl -fs "http://localhost:$BACKEND_PORT/actuator/health" >/dev/null 2>&1; then
  echo "Backend already running on $BACKEND_PORT."
else
  [ -f "$JAR" ] || { echo "Backend jar missing - run ./scripts/setup.sh first." >&2; exit 1; }
  (cd backend && nohup java -Xmx768m -jar "target/$(basename "$JAR")" > ../.local/logs/backend.log 2>&1 &)
  printf 'Starting backend'
  up=0
  for _ in $(seq 1 150); do
    if curl -fs "http://localhost:$BACKEND_PORT/actuator/health" 2>/dev/null | grep -q UP; then up=1; break; fi
    printf '.'; sleep 2
  done
  echo
  if [ "$up" = 0 ]; then echo "Backend did not start - see .local/logs/backend.log" >&2; tail -25 .local/logs/backend.log; exit 1; fi
fi

if curl -fs "http://localhost:$FRONTEND_PORT" >/dev/null 2>&1; then
  echo "Frontend already running on $FRONTEND_PORT."
else
  [ -d frontend/node_modules ] || (cd frontend && npm ci --no-audit --no-fund)
  (cd frontend && nohup npx vite --port "$FRONTEND_PORT" --strictPort > ../.local/logs/frontend.log 2>&1 &)
  for _ in $(seq 1 60); do curl -fs "http://localhost:$FRONTEND_PORT" >/dev/null 2>&1 && break; sleep 1; done
fi

cat <<EOF

MOMENTUM is running
  App        http://localhost:$FRONTEND_PORT
  API        http://localhost:$BACKEND_PORT/api/v1   (docs: http://localhost:$BACKEND_PORT/swagger-ui.html)

Demo sign-in (password Momentum2026): demo (learner with demo history), newbie (starts onboarding), admin
Logs: .local/logs   Stop with ./scripts/stop.sh
EOF
