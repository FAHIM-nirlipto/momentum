#!/usr/bin/env bash
# Runs every automated test: backend (unit + integration on an embedded PostgreSQL) and frontend (vitest).
cd "$(dirname "$0")/.."

echo "Backend tests (embedded PostgreSQL, no setup needed)"
(cd backend && mvn -q test); backend=$?
for f in backend/target/surefire-reports/*.txt; do [ -f "$f" ] && sed -n 4p "$f"; done

echo
echo "Frontend tests"
(cd frontend && npx vitest run); frontend=$?

if [ "$backend" = 0 ] && [ "$frontend" = 0 ]; then echo; echo "All tests passed."; exit 0; fi
echo; echo "Some tests failed (backend exit $backend, frontend exit $frontend)." >&2
exit 1
