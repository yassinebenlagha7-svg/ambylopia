#!/usr/bin/env bash
# Pull-based continuous deployment (run by amblyplay-update.timer). Fast-forwards the
# deployment files from GitHub and pulls the images that the Release workflow published
# after CI passed. Data volumes are never touched.
set -euo pipefail
cd "${APP_DIR:-/opt/amblyplay}"
git fetch -q --depth 1 origin main
if [ "$(git rev-parse HEAD)" != "$(git rev-parse FETCH_HEAD)" ]; then
  git reset -q --hard FETCH_HEAD   # tracked files only; .env is untracked and kept
  install -m 0644 deploy/server/systemd/*.service deploy/server/systemd/*.timer /etc/systemd/system/
  systemctl daemon-reload
fi
compose="docker compose -f compose.yaml -f compose.prod.yaml"
before=$($compose images -q 2>/dev/null | sort | tr '\n' ' ')
$compose pull -q
$compose up -d --remove-orphans --wait --wait-timeout 300
after=$($compose images -q | sort | tr '\n' ' ')
[ "$before" = "$after" ] || echo "deployed new images: $after"
docker image prune -f >/dev/null
