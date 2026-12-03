# DESTRUCTIVE (local development only): drops and recreates the momentum database. The backend re-creates the schema
# and the demo accounts on its next start. A dump of the old database is written to backups\ first.
param([switch]$Force)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')

if (-not $Force) {
    $answer = Read-Host "This deletes ALL data in database '$DbName' on port $DbPort. Type YES to continue"
    if ($answer -ne 'YES') { Write-Host 'Cancelled.'; exit 1 }
}
& (Join-Path $PSScriptRoot 'stop.ps1') | Out-Null
& (Join-Path $PSScriptRoot 'pg-local.ps1') start
$pg = $null
foreach ($c in @($env:PG_HOME, (Join-Path $env:USERPROFILE 'tools\pg17\pgsql'), (Join-Path $RepoRoot '.tools\pgsql'))) {
    if ($c -and (Test-Path (Join-Path $c 'bin\psql.exe'))) { $pg = $c; break }
}
if (-not $pg) { throw 'PostgreSQL binaries not found.' }
$env:PGPASSWORD = $DbPassword
$backups = Join-Path $RepoRoot 'backups'
New-Item -ItemType Directory -Force $backups | Out-Null
$dump = Join-Path $backups ("momentum-before-reset-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.sql')
& "$pg\bin\pg_dump.exe" -h localhost -p $DbPort -U $DbUser -f $dump $DbName
Write-Host "Backup written: $dump"
& "$pg\bin\psql.exe" -h localhost -p $DbPort -U postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS $DbName WITH (FORCE);" | Out-Host
& "$pg\bin\psql.exe" -h localhost -p $DbPort -U postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE $DbName OWNER $DbUser ENCODING 'UTF8';" | Out-Host
Write-Host 'Database reset. Run start.bat - the schema and demo accounts are created on startup.' -ForegroundColor Green