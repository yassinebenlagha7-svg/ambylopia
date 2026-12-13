#!/usr/bin/env bash
# Restore drill: decrypts a backup into a NEW scratch database, prints row counts and
# drops the scratch database. The live database is never modified.
#   bash restore-check.sh [/var/backups/amblyplay/<file>.dump.enc]   (default: newest)
set -euo pipefail
cd "${APP_DIR:-/opt/amblyplay}"
file=${1:-$(ls -t "${BACKUP_DIR:-/var/backups/amblyplay}"/amblyplay-*.dump.enc | head -1)}
scratch="restore_check_$(date -u +%s)"
compose="docker compose -f compose.yaml -f compose.prod.yaml"
$compose exec -T db createdb -U amblyowner "$scratch"
trap '$compose exec -T db dropdb -U amblyowner --if-exists "$scratch"' EXIT
start=$(date +%s)
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:${BACKUP_KEY:-/etc/amblyplay/backup.key}" -in "$file" \
  | $compose exec -T db pg_restore -U amblyowner -d "$scratch" --no-owner --exit-on-error
echo "restored $file into $scratch in $(( $(date +%s) - start )) s"
$compose exec -T db psql -U amblyowner -d "$scratch" -tAc \
  "select 'alembic', version_num from alembic_version union all
   select 'users', count(*)::text from users union all
   select 'profiles', count(*)::text from profiles union all
   select 'game_sessions', count(*)::text from game_sessions"
