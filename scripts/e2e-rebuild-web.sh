#!/usr/bin/env bash
# Rebuild only the web image of the disposable e2e stack after frontend changes.
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME=amblyplay-e2e WEB_PORT=8181 DB_PORT=55539 REDIS_PORT=56479
export ALLOWED_ORIGIN=http://localhost:8181 SEED_DEMO_HISTORY=true
docker compose up --build -d --wait --no-deps web
