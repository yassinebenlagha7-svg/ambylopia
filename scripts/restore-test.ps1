param([Parameter(Mandatory=$true)][string]$BackupPath)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$resolvedBackup = (Resolve-Path -LiteralPath $BackupPath).Path
if ([IO.Path]::GetExtension($resolvedBackup) -ne '.dump') { throw 'Expected a pg_dump .dump archive' }
# Always restore into a new isolated database. Never drop or overwrite persistent environments.
$recoveryDatabase = 'amblyplay_recovery_' + (Get-Date -Format 'yyyyMMddHHmmss')
docker compose cp $resolvedBackup db:/tmp/amblyplay-restore.dump
if ($LASTEXITCODE -ne 0) { throw 'Backup copy failed' }
docker compose exec -T db createdb -U amblyowner $recoveryDatabase
if ($LASTEXITCODE -ne 0) { throw 'Recovery database creation failed' }
docker compose exec -T db pg_restore -U amblyowner -d $recoveryDatabase --exit-on-error /tmp/amblyplay-restore.dump
if ($LASTEXITCODE -ne 0) { throw 'Restore failed; inspect the isolated recovery database' }
docker compose exec -T db psql -U amblyowner -d $recoveryDatabase -c 'SELECT count(*) AS restored_profiles FROM profiles;'
Write-Host "Restored into isolated database $recoveryDatabase. Production was not replaced."
