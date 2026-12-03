#!/usr/bin/env bash
# DESTRUCTIVE: drops and recreates the momentum database (docker or local PostgreSQL). Backend recreates the schema.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
read -r -p "Delete ALL data in ${DB_NAME:-momentum}? Type YES: " a; [ "$a" = YES ] || exit 1
export PGPASSWORD="${DB_PASSWORD:-momentum_local}"
psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5434}" -U postgres -c "DROP DATABASE IF EXISTS ${DB_NAME:-momentum} WITH (FORCE);"
psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5434}" -U postgres -c "CREATE DATABASE ${DB_NAME:-momentum} OWNER ${DB_USERNAME:-momentum};"
echo 'Database reset.'
