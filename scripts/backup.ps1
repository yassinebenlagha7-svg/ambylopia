$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$backupDirectory = Join-Path $projectRoot 'backups'
New-Item -ItemType Directory -Force -Path $backupDirectory | Out-Null
$backupName = 'amblyplay-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump'
$minioBackupName = 'amblyplay-minio-' + (Get-Date -Format 'yyyyMMdd-HHmmss')

# Backup PostgreSQL
Write-Host "Backing up PostgreSQL..."
docker compose exec -T db pg_dump -U amblyowner -d amblyplay -Fc -f /tmp/amblyplay-backup.dump
if ($LASTEXITCODE -ne 0) { throw 'Database backup failed' }
docker compose cp db:/tmp/amblyplay-backup.dump (Join-Path $backupDirectory $backupName)
if ($LASTEXITCODE -ne 0) { throw 'Backup copy failed' }

# Backup MinIO data
Write-Host "Backing up MinIO data..."
docker compose exec -T minio mc alias set local http://localhost:9000 amblyplay $env:MINIO_PASSWORD
docker compose exec -T minio mc mirror local/amblyplay-exports /tmp/minio-backup
docker run --rm -v /tmp/minio-backup:/data -v ${backupDirectory}:/backup alpine tar czf /backup/${minioBackupName}.tar.gz -C /data .
if ($LASTEXITCODE -ne 0) { throw 'MinIO backup failed' }

Write-Host "Backups saved: backups/$backupName and backups/${minioBackupName}.tar.gz"