#!/usr/bin/env bash
# One-time (idempotent) server setup for Ubuntu 24.04. Run as root:
#   TUNNEL_TOKEN=... PUBLIC_ORIGIN=https://amblyplay.app bash bootstrap.sh
# Secrets are generated here, on the server, and never leave it (except that the
# operator may read DEMO_PASSWORD once to share it with evaluators).
set -euo pipefail
APP=/opt/amblyplay
REPO=${REPO:-https://github.com/yassinebenlagha7-svg/ambylopia.git}
BRANCH=${BRANCH:-main}
: "${PUBLIC_ORIGIN:?set PUBLIC_ORIGIN, e.g. https://amblyplay.app}"

export DEBIAN_FRONTEND=noninteractive
if ! command -v docker >/dev/null; then
  apt-get update -q
  apt-get install -yq ca-certificates curl git openssl unattended-upgrades
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -yq docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi
systemctl enable --now docker unattended-upgrades

# 1 GiB VMs need swap for PostgreSQL + API + image pulls.
if ! grep -q "^/swapfile" /proc/swaps; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo 'vm.swappiness=10' > /etc/sysctl.d/90-amblyplay.conf && sysctl -q --system
fi

if [ ! -d "$APP/.git" ]; then
  git clone --depth 1 --branch "$BRANCH" "$REPO" "$APP"
fi
cd "$APP"

secret() { openssl rand -hex 24; }
if [ ! -f .env ]; then
  owner=$(secret); app=$(secret)
  umask 077
  cat > .env <<ENV
POSTGRES_PASSWORD=$owner
APP_DB_PASSWORD=$app
DEMO_PASSWORD=$(secret)
ALLOWED_ORIGIN=$PUBLIC_ORIGIN
SECURE_COOKIES=true
SEED_DEMO_HISTORY=true
IMAGE_TAG=main
ENV
fi
# The tunnel token may be (re)supplied on any run; it is stored only in .env (0600).
if [ -n "${TUNNEL_TOKEN:-}" ]; then
  sed -i '/^TUNNEL_TOKEN=/d' .env && echo "TUNNEL_TOKEN=$TUNNEL_TOKEN" >> .env
fi
sed -i "s#^ALLOWED_ORIGIN=.*#ALLOWED_ORIGIN=$PUBLIC_ORIGIN#" .env
chmod 600 .env

install -d -m 700 /etc/amblyplay /var/backups/amblyplay
[ -f /etc/amblyplay/backup.key ] || (umask 077 && openssl rand -base64 48 > /etc/amblyplay/backup.key)

install -m 0644 deploy/server/systemd/*.service deploy/server/systemd/*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now amblyplay-backup.timer amblyplay-update.timer amblyplay-heal.timer

docker compose -f compose.yaml -f compose.prod.yaml pull -q
docker compose -f compose.yaml -f compose.prod.yaml up -d --wait --wait-timeout 300
docker compose -f compose.yaml -f compose.prod.yaml ps --format '{{.Service}} {{.Status}}'
