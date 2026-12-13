param(
    [Parameter(Position = 0)]
    [ValidateSet("backend-test", "backend-run", "frontend-dev", "frontend-build", "frontend-typecheck")]
    [string]$Task = "backend-test"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$JdkHome = Join-Path $env:USERPROFILE ".jdk\jdk-25\jdk-25.0.2"

if (Test-Path $JdkHome) {
    $env:JAVA_HOME = $JdkHome
    $env:Path = "$JdkHome\bin;$env:Path"
}

switch ($Task) {
    "backend-test" {
        Push-Location "$Root\backend"
        & .\mvnw.cmd test
        Pop-Location
    }
    "backend-run" {
        Push-Location "$Root\backend"
        if (-not $env:SPRING_PROFILES_ACTIVE) {
            $env:SPRING_PROFILES_ACTIVE = "local-h2"
        }
        & .\mvnw.cmd spring-boot:run
        Pop-Location
    }
    "frontend-dev" {
        Push-Location "$Root\frontend"
        npm run dev
        Pop-Location
    }
    "frontend-build" {
        Push-Location "$Root\frontend"
        npm run build
        Pop-Location
    }
    "frontend-typecheck" {
        Push-Location "$Root\frontend"
        npx tsc --noEmit
        Pop-Location
    }
}
