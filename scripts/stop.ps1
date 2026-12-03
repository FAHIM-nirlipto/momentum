# Stops the frontend, the backend and the database.
. (Join-Path $PSScriptRoot 'common.ps1')
foreach ($port in @($FrontendPort, $BackendPort)) {
    $procs = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($p in $procs) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue; Write-Host "Stopped process $p on port $port" }
}
if (Get-Command docker -ErrorAction SilentlyContinue) {
    Push-Location $RepoRoot; docker compose stop db; Pop-Location
} else {
    & (Join-Path $PSScriptRoot 'pg-local.ps1') stop
}
Write-Host 'MOMENTUM stopped.'
