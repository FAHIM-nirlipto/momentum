# Starts the database, the backend (port 8096) and the frontend (port 5181), waits until they answer, prints URLs.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
$logs = Join-Path $RepoRoot '.local\logs'
New-Item -ItemType Directory -Force $logs | Out-Null

function Listening($port) { [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) }

# 1. database
if (Get-Command docker -ErrorAction SilentlyContinue) {
    Push-Location $RepoRoot; docker compose up -d db | Out-Null; Pop-Location
} else {
    & (Join-Path $PSScriptRoot 'pg-local.ps1') start
}

# 2. backend (migrates the schema and loads the skill catalog on startup)
if (Listening $BackendPort) {
    Write-Host "Backend already running on $BackendPort."
} else {
    $jar = Join-Path $RepoRoot 'backend\target\momentum-backend-0.1.0-SNAPSHOT.jar'
    if (-not (Test-Path $jar)) { Write-Host 'Backend jar missing - run setup.bat first.' -ForegroundColor Red; exit 1 }
    Start-Process -FilePath 'java' -ArgumentList @('-Xmx768m', '-jar', "`"$jar`"") -WorkingDirectory (Join-Path $RepoRoot 'backend') -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $logs 'backend.log') -RedirectStandardError (Join-Path $logs 'backend.err.log') | Out-Null
    Write-Host 'Starting backend ...' -NoNewline
    $deadline = (Get-Date).AddSeconds(300)
    while ((Get-Date) -lt $deadline) {
        try { if ((Invoke-RestMethod "http://localhost:$BackendPort/actuator/health" -TimeoutSec 2).status -eq 'UP') { break } } catch { }
        Start-Sleep 2; Write-Host '.' -NoNewline
    }
    Write-Host ''
    try { $ok = (Invoke-RestMethod "http://localhost:$BackendPort/actuator/health" -TimeoutSec 2).status -eq 'UP' } catch { $ok = $false }
    if (-not $ok) {
        Write-Host "Backend did not start. Last log lines ($logs\backend.log):" -ForegroundColor Red
        Get-Content (Join-Path $logs 'backend.log') -Tail 25 -ErrorAction SilentlyContinue
        exit 1
    }
}

# 3. frontend (Vite dev server: proxies /api to the backend)
if (Listening $FrontendPort) {
    Write-Host "Frontend already running on $FrontendPort."
} else {
    Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', "npx vite --port $FrontendPort --strictPort > `"$logs\frontend.log`" 2>&1") `
        -WorkingDirectory (Join-Path $RepoRoot 'frontend') -WindowStyle Hidden | Out-Null
    $deadline = (Get-Date).AddSeconds(60)
    while ((Get-Date) -lt $deadline -and -not (Listening $FrontendPort)) { Start-Sleep 1 }
    if (-not (Listening $FrontendPort)) { Write-Host "Frontend did not start - see $logs\frontend.log" -ForegroundColor Red; exit 1 }
}

Write-Host ''
Write-Host 'MOMENTUM is running' -ForegroundColor Green
Write-Host "  App        http://localhost:$FrontendPort"
Write-Host "  API        http://localhost:$BackendPort/api/v1   (docs: http://localhost:$BackendPort/swagger-ui.html)"
Write-Host "  Database   localhost:$DbPort / $DbName"
Write-Host ''
Write-Host 'Demo sign-in (password Momentum2026):'
Write-Host '  demo       learner with three weeks of demo history (Premium)'
Write-Host '  newbie     fresh account - starts with onboarding'
Write-Host '  admin      admin dashboard'
Write-Host "Logs: $logs   Stop with stop.bat"
