# Windows version of run.sh: loads the instance settings, then runs k6.
#   run.ps1                          use .env
#   run.ps1 -Instance automate-be    use .env.automate-be
#   run.ps1 -Journey create-lead     choose what the user does (default: access)
#   run.ps1 inspect                  validate the script, sends nothing
#   run.ps1 cleanup -RunId <run ID>  list the leads that run created; add -Delete to delete them
param(
    [ValidateSet('run', 'inspect', 'cleanup')][string]$Command = 'run',
    [ValidatePattern('^[A-Za-z0-9_-]*$')][string]$Instance = '',
    [string]$Journey = '',
    [ValidatePattern('^[A-Za-z0-9-]*$')][string]$RunId = '',
    [switch]$Delete
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)

if ($Command -eq 'cleanup' -and -not $RunId) {
    Write-Host 'Add -RunId with the run ID that the test printed, for example k6-20261223-161423.'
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

# Values reach k6 as environment variables, not arguments, so they stay out of process lists.
if ($Command -eq 'cleanup') { & k6 run scripts/cleanup.js } else { & k6 $Command src/main.js }
exit $LASTEXITCODE
