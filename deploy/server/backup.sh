#!/usr/bin/env bash
# Nightly encrypted PostgreSQL backup (amblyplay-backup.timer). Keeps 7 days locally,
# matching the retention stated in the privacy notice. If /etc/amblyplay/backup-sas-url
# exists (an Azure Blob container SAS URL with write permission), each archive is also
# copied off the VM; the container's lifecycle rule deletes copies after 7 days.
set -euo pipefail
cd "${APP_DIR:-/opt/amblyplay}"
dir=${BACKUP_DIR:-/var/backups/amblyplay}; key=${BACKUP_KEY:-/etc/amblyplay/backup.key}
name="amblyplay-$(date -u +%Y%m%d-%H%M%S).dump.enc"
docker compose -f compose.yaml -f compose.prod.yaml exec -T db \
  pg_dump -U amblyowner -d amblyplay --format=custom --no-owner \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass "file:$key" -out "$dir/$name"
chmod 600 "$dir/$name"
size=$(stat -c %s "$dir/$name")
[ "$size" -gt 1024 ] || { echo "backup suspiciously small ($size bytes)" >&2; exit 1; }
find "$dir" -name 'amblyplay-*.dump.enc' -mtime +7 -delete
if [ -s /etc/amblyplay/backup-sas-url ]; then
  sas=$(cat /etc/amblyplay/backup-sas-url)
  curl -fsS -X PUT -H "x-ms-blob-type: BlockBlob" --data-binary "@$dir/$name" \
    "${sas%%\?*}/$name?${sas#*\?}" >/dev/null
  echo "uploaded $name off-host"
fi
echo "backup ok: $name ($size bytes)"
