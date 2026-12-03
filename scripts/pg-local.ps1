# Portable local PostgreSQL for Windows (no Docker, no admin rights, no installer).
# Usage: powershell -ExecutionPolicy Bypass -File scripts\pg-local.ps1 <install|init|start|stop|status|psql>
#   install  download the official EDB PostgreSQL 17 Windows binaries zip into .tools\pgsql (skipped if found)
#   init     create the data directory (.local\pgdata), the momentum role and database
#   start    start the server on $env:DB_PORT (default 5434); log in .local\postgres.log
#   stop     fast shutdown
#   status   pg_ctl status
#   psql     open psql connected to the momentum database
# Binaries are looked up in $env:PG_HOME, then %USERPROFILE%\tools\pg17\pgsql, then <repo>\.tools\pgsql.
param([Parameter(Position = 0)][string]$Command = 'status')
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')

$PgZipUrl = 'https://get.enterprisedb.com/postgresql/postgresql-17.6-1-windows-x64-binaries.zip'

function Find-PgHome {
    foreach ($c in @($env:PG_HOME, (Join-Path $env:USERPROFILE 'tools\pg17\pgsql'), (Join-Path $RepoRoot '.tools\pgsql'))) {
        if ($c -and (Test-Path (Join-Path $c 'bin\pg_ctl.exe'))) { return $c }
    }
    return $null
}

function Install-Pg {
    $existing = Find-PgHome
    if ($existing) { Write-Host "PostgreSQL binaries found: $existing"; return $existing }
    $tools = Join-Path $RepoRoot '.tools'
    New-Item -ItemType Directory -Force $tools | Out-Null
    $zip = Join-Path $tools 'pgsql.zip'
    Write-Host "Downloading PostgreSQL 17 binaries (~330 MB) from $PgZipUrl ..."
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest -Uri $PgZipUrl -OutFile $zip -UseBasicParsing
    Expand-Archive $zip -DestinationPath $tools -Force
    Remove-Item $zip
    return (Join-Path $tools 'pgsql')
}

$pgData = Join-Path $RepoRoot '.local\pgdata'
$pgLog = Join-Path $RepoRoot '.local\postgres.log'

# pg_ctl's server child inherits stdout, so a plain "& pg_ctl start | Out-Host" never returns. Run it detached.
function Start-PgServer([string]$pg) {
    $p = Start-Process -FilePath "$pg\bin\pg_ctl.exe" -ArgumentList @('-D', "`"$pgData`"", '-l', "`"$pgLog`"", '-o', "`"-p $DbPort`"", '-w', 'start') -NoNewWindow -PassThru -RedirectStandardOutput (Join-Path $RepoRoot '.local\pg_ctl.out')
    # WaitForExit, not -Wait: Start-Process -Wait also waits for the (long-lived) postgres child.
    $null = $p.Handle   # caches the handle so ExitCode is available after exit (PS 5.1 quirk)
    $p.WaitForExit()
    if ($p.ExitCode -ne 0) { throw "pg_ctl start failed - see $pgLog" }
    Write-Host "PostgreSQL started on port $DbPort."
}

switch ($Command) {
    'install' { Install-Pg | Out-Null }
    'init' {
        $pg = Install-Pg
        if (Test-Path (Join-Path $pgData 'PG_VERSION')) { Write-Host "Data directory already initialised: $pgData"; break }
        New-Item -ItemType Directory -Force (Split-Path $pgData) | Out-Null
        $pwFile = Join-Path $RepoRoot '.local\pg-superuser.pw'
        [IO.File]::WriteAllText($pwFile, $DbPassword)
        & "$pg\bin\initdb.exe" -D $pgData -U postgres --pwfile=$pwFile -E UTF8 --locale=C -A scram-sha-256 | Out-Host
        Remove-Item $pwFile
        Start-PgServer $pg
        $env:PGPASSWORD = $DbPassword
        & "$pg\bin\psql.exe" -h localhost -p $DbPort -U postgres -v ON_ERROR_STOP=1 -c "CREATE ROLE $DbUser LOGIN PASSWORD '$DbPassword';" | Out-Host
        & "$pg\bin\psql.exe" -h localhost -p $DbPort -U postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE $DbName OWNER $DbUser ENCODING 'UTF8';" | Out-Host
        Write-Host "Initialised. Database '$DbName' owned by '$DbUser' on port $DbPort."
    }
    'start' {
        $pg = Find-PgHome; if (-not $pg) { throw 'PostgreSQL binaries not found. Run: scripts\pg-local.ps1 install' }
        & "$pg\bin\pg_ctl.exe" -D $pgData status *> $null
        if ($LASTEXITCODE -eq 0) { Write-Host 'PostgreSQL already running.'; break }
        Start-PgServer $pg
    }
    'stop' {
        $pg = Find-PgHome; if ($pg) { & "$pg\bin\pg_ctl.exe" -D $pgData -m fast stop | Out-Host }
    }
    'status' {
        $pg = Find-PgHome; if (-not $pg) { Write-Host 'PostgreSQL binaries not installed.'; break }
        & "$pg\bin\pg_ctl.exe" -D $pgData status | Out-Host
    }
    'psql' {
        $pg = Find-PgHome; $env:PGPASSWORD = $DbPassword
        & "$pg\bin\psql.exe" -h localhost -p $DbPort -U $DbUser $DbName
    }
    default { throw "Unknown command '$Command'" }
}
