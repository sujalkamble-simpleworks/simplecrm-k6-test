# Windows version of run.sh: loads the instance settings, then runs k6.
#   run.ps1                          use .env
#   run.ps1 -Instance automate-be    use .env.automate-be
#   run.ps1 -Journey convert-lead    choose what the user does (default: access)
#   run.ps1 -Dashboard               save an HTML report with graphs, and watch longer tests live
#   run.ps1 inspect                  validate the script, sends nothing
#   run.ps1 modules                  save the CRM's module list to data/
#   run.ps1 health                   check that the CRM answers and login works, creates nothing
#   run.ps1 cleanup -RunId <run ID>  list the records that run created; add -Delete to delete them
param(
    [ValidateSet('run', 'inspect', 'cleanup', 'modules', 'health')][string]$Command = 'run',
    [ValidatePattern('^[A-Za-z0-9_-]*$')][string]$Instance = '',
    [string]$Journey = '',
    [switch]$Dashboard,
    [ValidatePattern('^[A-Za-z0-9-]*$')][string]$RunId = '',
    [switch]$Delete
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)

if ($Command -eq 'cleanup' -and -not $RunId) {
    Write-Host 'Add -RunId with the run ID that the test printed, for example k6-20261223-161423.'
    exit 1
}

if ($Dashboard -and $Command -ne 'run') {
    Write-Host '-Dashboard only works when running a journey.'
    exit 1
}

if ($Command -ne 'inspect') {
    $envFile = if ($Instance) { ".env.$Instance" } else { '.env' }
    if (-not (Test-Path -LiteralPath $envFile)) {
        Write-Host "$envFile not found. Copy .env.example to $envFile and fill it in."
        exit 1
    }
    foreach ($line in Get-Content -LiteralPath $envFile -Encoding UTF8) {
        if ($line -notmatch '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') { continue }
        $key = $Matches[1]
        $value = $Matches[2]
        if ($value -match '^"(.*)"$' -or $value -match "^'(.*)'$") { $value = $Matches[1] }
        # A variable that is already set wins over the file.
        if (-not [Environment]::GetEnvironmentVariable($key)) {
            [Environment]::SetEnvironmentVariable($key, $value)
        }
    }
}

if ($Journey) { $env:JOURNEY = $Journey }
if ($Command -eq 'cleanup') {
    $env:TEST_ID = $RunId
    $env:CLEANUP_DELETE = if ($Delete) { 'yes' } else { 'no' }
} elseif (-not $env:TEST_ID) {
    $env:TEST_ID = 'k6-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
}

# A terminal opened before k6 was installed has an old PATH, so reload the saved one.
if (-not (Get-Command k6 -ErrorAction SilentlyContinue)) {
    $env:Path += ';' + [Environment]::GetEnvironmentVariable('Path', 'Machine')
    if (-not (Get-Command k6 -ErrorAction SilentlyContinue)) {
        Write-Host 'k6 not found. Install it with: winget install k6 --source winget'
        exit 1
    }
}

# k6's own web dashboard. Any K6_WEB_DASHBOARD_... setting that is already set is kept.
if ($Dashboard) {
    $report = "results/$env:TEST_ID.html"
    New-Item -ItemType Directory -Force -Path results | Out-Null
    $env:K6_WEB_DASHBOARD = 'true'
    $env:K6_WEB_DASHBOARD_EXPORT = $report

    # The live page of k6 2.4.0 goes blank when it updates before the first iteration has finished.
    # A smoke test is one iteration, so it only gets the report. The short period gives k6 enough data for it.
    $isSmoke = -not $env:PROFILE -or $env:PROFILE -eq 'smoke'
    $openReport = $isSmoke -and $env:K6_WEB_DASHBOARD_OPEN -ne 'false'
    if ($isSmoke) {
        $defaults = @{ PORT = '-1'; PERIOD = '1s' }
        $env:K6_WEB_DASHBOARD_OPEN = 'false'
    } else {
        $defaults = @{ OPEN = 'true'; PERIOD = '30s' }
        Write-Host 'Dashboard: k6 keeps running until you close its browser tab.'
    }
    foreach ($name in $defaults.Keys) {
        if (-not [Environment]::GetEnvironmentVariable("K6_WEB_DASHBOARD_$name")) {
            [Environment]::SetEnvironmentVariable("K6_WEB_DASHBOARD_$name", $defaults[$name])
        }
    }
}

# Values reach k6 as environment variables, not arguments, so they stay out of process lists.
switch ($Command) {
    'cleanup' { & k6 run scripts/cleanup.js }
    'modules' { & k6 run scripts/fetch-modules.js }
    'health' { & k6 run scripts/healthcheck.js }
    default { & k6 $Command src/main.js }
}
$result = $LASTEXITCODE
if ($Dashboard -and (Test-Path -LiteralPath $report)) {
    Write-Host "Report: $report"
    if ($openReport) { Invoke-Item -LiteralPath $report }
}
exit $result
