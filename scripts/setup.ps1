# One-time setup: checks Java 21, Node.js and Docker (optional), prepares PostgreSQL, builds backend and frontend.
# The schema (Flyway migrations), the skill-roadmap catalog and the dev demo accounts are created when the backend first starts.
# native tools write progress to stderr; failures are detected through exit codes
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'common.ps1')

function Step($n, $text) { Write-Host "`n[$n] $text" -ForegroundColor Cyan }
function Fail($text) { Write-Host "  X $text" -ForegroundColor Red; exit 1 }
function Ok($text) { Write-Host "  OK $text" -ForegroundColor Green }

Step 1 'Java 21'
$java = Get-Command java -ErrorAction SilentlyContinue
if (-not $java) { Fail 'Java not found. Install JDK 21 (e.g. Eclipse Temurin) or set JAVA_HOME.' }
$v = (cmd /c "java -version 2>&1" | Select-Object -First 1)
if ($v -notmatch '"21') { Fail "Java 21 is required, found: $v" }
Ok $v
if (-not (Get-Command mvn -ErrorAction SilentlyContinue)) { Fail 'Maven 3.9+ not found on PATH.' }
Ok 'Maven found'

Step 2 'Node.js'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail 'Node.js 20+ not found. Install it from nodejs.org.' }
Ok "Node $(node --version)"

Step 3 'PostgreSQL 17'
if (Get-Command docker -ErrorAction SilentlyContinue) {
    Push-Location $RepoRoot; docker compose up -d db; $code = $LASTEXITCODE; Pop-Location
    if ($code -ne 0) { Fail 'docker compose up failed.' }
} else {
    Write-Host '  - Docker not found: using the portable PostgreSQL (no admin rights needed).'
    & (Join-Path $PSScriptRoot 'pg-local.ps1') init
    & (Join-Path $PSScriptRoot 'pg-local.ps1') start
}
Ok "Database on port $DbPort"

Step 4 'Build the backend (also runs the unit tests later via test.bat)'
Push-Location (Join-Path $RepoRoot 'backend')
mvn -q -DskipTests package
$code = $LASTEXITCODE
Pop-Location
if ($code -ne 0) { Fail 'Backend build failed (see the Maven output above).' }
Ok 'backend/target/momentum-backend-0.1.0-SNAPSHOT.jar'

Step 5 'Install frontend dependencies'
Push-Location (Join-Path $RepoRoot 'frontend')
npm install --no-audit --no-fund
$code = $LASTEXITCODE
Pop-Location
if ($code -ne 0) { Fail 'npm install failed.' }
Ok 'frontend/node_modules'

Step 6 'Build the frontend'
Push-Location (Join-Path $RepoRoot 'frontend')
npm run build
$code = $LASTEXITCODE
Pop-Location
if ($code -ne 0) { Fail 'Frontend build failed.' }
Ok 'frontend/dist'

Write-Host "`nSetup complete. Run start.bat - the first start creates the schema and the demo accounts." -ForegroundColor Green
