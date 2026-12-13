#!/usr/bin/env bash
# Disposable stack for browser tests: separate compose project, volume and ports,
# seeded with synthetic history. Never touches the development database.
#   scripts/e2e-stack.sh up | down
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME=amblyplay-e2e WEB_PORT=8181 DB_PORT=${E2E_DB_PORT:-54539} REDIS_PORT=56479
export ALLOWED_ORIGIN=http://localhost:8181 SEED_DEMO_HISTORY=true LOGIN_RATE_LIMIT=200
case "${1:-up}" in
  # Always start from a fresh, freshly seeded e2e database for deterministic runs.
  up) docker compose down --volumes && docker compose up --build -d --wait --wait-timeout 240 ;;
  down) docker compose down --volumes ;;  # e2e project only
  *) echo "usage: $0 up|down" >&2; exit 2 ;;
esac
