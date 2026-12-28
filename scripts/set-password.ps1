# Asks for the normal password, hides it while you type, and saves it in the settings file.
#   set-password.ps1                           update .env
#   set-password.ps1 -Instance baseline-dev    update .env.baseline-dev
param([ValidatePattern('^[A-Za-z0-9_-]*$')][string]$Instance = '')

# Find the settings file to update. It must already exist.
$ErrorActionPreference = 'Stop'
$name = if ($Instance) { ".env.$Instance" } else { '.env' }
$path = Join-Path (Split-Path -Parent $PSScriptRoot) $name
if (-not (Test-Path -LiteralPath $path)) {
    Write-Host "$name not found. Copy .env.example to $name first."
    exit 1
}

# Ask for the password without showing it. Over 100 characters means an encrypted value, which is refused.
$secure = Read-Host "Normal password for $name (hidden while you type)" -AsSecureString
$password = (New-Object System.Net.NetworkCredential('', $secure)).Password
if ($password.Length -eq 0 -or $password.Length -gt 100) {
    Write-Host 'Nothing was changed. Enter the normal password, not the encrypted value.'
    exit 1
}

# Replace the two password lines and keep every other line. Saved as UTF-8 without a BOM.
# Quoted, so that spaces at either end are kept.
$lines = @(Get-Content -LiteralPath $path -Encoding UTF8 |
    Where-Object { $_ -notmatch '^\s*(CRM_PASSWORD|CRM_PASSWORD_ENCRYPTED)\s*=' })
$lines += "CRM_PASSWORD=`"$password`""
$lines += 'CRM_PASSWORD_ENCRYPTED=false'
[IO.File]::WriteAllLines($path, [string[]]$lines, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Saved to $name. k6 will encrypt the password at each login."
