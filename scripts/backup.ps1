$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$backupDirectory = Join-Path $projectRoot 'backups'
New-Item -ItemType Directory -Force -Path $backupDirectory | Out-Null
$backupName = 'amblyplay-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump'
# Write binary inside the container; PowerShell text redirection corrupts pg_dump archives.
docker compose exec -T db pg_dump -U amblyowner -d amblyplay -Fc -f /tmp/amblyplay-backup.dump
if ($LASTEXITCODE -ne 0) { throw 'Database backup failed' }
docker compose cp db:/tmp/amblyplay-backup.dump (Join-Path $backupDirectory $backupName)
if ($LASTEXITCODE -ne 0) { throw 'Backup copy failed' }
Write-Host "Backup saved: backups/$backupName"
