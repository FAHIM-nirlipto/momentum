#!/usr/bin/env bash
# Linux/macOS: stop the backend, the frontend and (if Docker is used) the database container.
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
pkill -f "momentum-backend-0.1.0-SNAPSHOT.jar" || true
pkill -f "vite --port ${FRONTEND_PORT:-5181}" || true
if command -v docker >/dev/null; then docker compose stop db; fi
echo "MOMENTUM stopped."
