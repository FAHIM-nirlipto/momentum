# Shared settings for the Windows scripts. Values come from .env (if present), then these defaults.
$RepoRoot = Split-Path $PSScriptRoot -Parent

$envFile = Join-Path $RepoRoot '.env'
if (Test-Path $envFile) {
    foreach ($line in Get-Content $envFile) {
        if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$' -and -not [Environment]::GetEnvironmentVariable($Matches[1])) {
            [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim('"'))
        }
    }
}

function Get-Setting([string]$Name, [string]$Default) {
    $v = [Environment]::GetEnvironmentVariable($Name)
    if ($v) { return $v } else { return $Default }
}

$DbHost = Get-Setting 'DB_HOST' 'localhost'
$DbPort = Get-Setting 'DB_PORT' '5434'
$DbName = Get-Setting 'DB_NAME' 'momentum'
$DbUser = Get-Setting 'DB_USERNAME' 'momentum'
$DbPassword = Get-Setting 'DB_PASSWORD' 'momentum_local'
$BackendPort = Get-Setting 'BACKEND_PORT' '8096'
$FrontendPort = Get-Setting 'FRONTEND_PORT' '5181'

# Portable JDK 21 / Maven used on the original dev machine; any JDK 21 + Maven 3.9 on PATH works too.
foreach ($jdk in @($env:JAVA_HOME, (Join-Path $env:USERPROFILE 'tools\jdk-21.0.13+9'))) {
    if ($jdk -and (Test-Path (Join-Path $jdk 'bin\java.exe'))) { $env:JAVA_HOME = $jdk; break }
}
$mvnHome = Join-Path $env:USERPROFILE 'tools\apache-maven-3.9.9'
if ($env:JAVA_HOME) { $env:Path = "$env:JAVA_HOME\bin;$env:Path" }
if (Test-Path $mvnHome) { $env:Path = "$mvnHome\bin;$env:Path" }
