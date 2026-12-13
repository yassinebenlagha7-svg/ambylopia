$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $projectRoot '.env'
if (Test-Path -LiteralPath $envPath) { Write-Host '.env already exists; preserving it'; exit 0 }
function New-Secret {
    $secretBytes = New-Object byte[] 24
    $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
    $generator.GetBytes($secretBytes)
    $generator.Dispose()
    return ([BitConverter]::ToString($secretBytes)).Replace('-', '').ToLowerInvariant()
}
$ownerSecret = New-Secret
$appSecret = New-Secret
$demoSecret = New-Secret
$minioSecret = New-Secret
@"
POSTGRES_PASSWORD=$ownerSecret
APP_DB_PASSWORD=$appSecret
DEMO_PASSWORD=$demoSecret
MINIO_PASSWORD=$minioSecret
DATABASE_URL=postgresql+psycopg://amblyapp:${appSecret}@localhost:55439/amblyplay
MIGRATION_DATABASE_URL=postgresql+psycopg://amblyowner:${ownerSecret}@localhost:55439/amblyplay
REDIS_URL=redis://localhost:56379/0
ALLOWED_ORIGIN=http://localhost:8080
SECURE_COOKIES=false
"@ | Set-Content -LiteralPath $envPath -Encoding ascii
Write-Host 'Generated local secrets in .env. Read DEMO_PASSWORD locally to sign in.'