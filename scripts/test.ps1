# Runs every automated test: backend (unit + integration on an embedded PostgreSQL) and frontend (vitest).
. (Join-Path $PSScriptRoot 'common.ps1')

Write-Host "`nBackend tests (embedded PostgreSQL, no setup needed)" -ForegroundColor Cyan
Push-Location (Join-Path $RepoRoot 'backend'); mvn -q test; $backend = $LASTEXITCODE; Pop-Location
Get-ChildItem (Join-Path $RepoRoot 'backend\target\surefire-reports') -Filter *.txt -ErrorAction SilentlyContinue | ForEach-Object { (Get-Content $_.FullName)[3] }

Write-Host "`nFrontend tests" -ForegroundColor Cyan
Push-Location (Join-Path $RepoRoot 'frontend'); npx vitest run; $frontend = $LASTEXITCODE; Pop-Location

if ($backend -eq 0 -and $frontend -eq 0) { Write-Host "`nAll tests passed." -ForegroundColor Green; exit 0 }
Write-Host "`nSome tests failed (backend exit $backend, frontend exit $frontend)." -ForegroundColor Red
exit 1
