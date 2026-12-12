param(
  [ValidateSet("TrueFoundry", "MongoDB")]
  [string]$Target = "TrueFoundry"
)

$ErrorActionPreference = "Stop"
$EnvPath = Join-Path (Split-Path -Parent $PSScriptRoot) ".env"
if (-not (Test-Path $EnvPath)) {
  Copy-Item (Join-Path (Split-Path -Parent $PSScriptRoot) ".env.example") $EnvPath
}

function Set-EnvKeyPreservingFile {
  param(
    [string]$FilePath,
    [hashtable]$Updates
  )
  $lines = [System.Collections.Generic.List[string]]::new()
  if (Test-Path $FilePath) {
    foreach ($line in [System.IO.File]::ReadAllLines($FilePath)) {
      $lines.Add($line)
    }
  }

  foreach ($key in $Updates.Keys) {
    $val = $Updates[$key]
    $matched = $false
    for ($i = 0; $i -lt $lines.Count; $i++) {
      if ($lines[$i] -match "^\s*$([regex]::Escape($key))\s*=") {
        $lines[$i] = "$key=$val"
        $matched = $true
        break
      }
    }
    if (-not $matched) {
      $lines.Add("$key=$val")
    }
  }

  [System.IO.File]::WriteAllLines($FilePath, $lines)
}

if ($Target -eq "TrueFoundry") {
  Write-Host "`n=== PolicyPrism Safe TrueFoundry .env Updater (Preserves Existing Settings) ===" -ForegroundColor Cyan
  $baseUrl = Read-Host "1. Enter TRUEFOUNDRY_BASE_URL (press Enter for https://gateway.truefoundry.ai)"
  if ([string]::IsNullOrWhiteSpace($baseUrl)) { $baseUrl = "https://gateway.truefoundry.ai" }

  $secKey = Read-Host "2. Enter TRUEFOUNDRY_API_KEY (typing is hidden)" -AsSecureString
  $plainKey = [Net.NetworkCredential]::new("", $secKey).Password

  $modelA = Read-Host "3. Enter TRUEFOUNDRY_MODEL_A (or press Enter to auto-discover first)"
  $modelB = Read-Host "4. Enter TRUEFOUNDRY_MODEL_B from a 2nd family (or press Enter to auto-discover first)"

  $updates = @{
    "TRUEFOUNDRY_BASE_URL" = $baseUrl.Trim()
    "TRUEFOUNDRY_API_KEY"  = $plainKey.Trim()
    "MAX_LLM_CALLS_PER_EXPERIMENT" = "160"
    "MAX_GLOBAL_LLM_CALLS" = "500"
  }
  if (-not [string]::IsNullOrWhiteSpace($modelA)) {
    $updates["TRUEFOUNDRY_MODEL_A"] = $modelA.Trim()
    $updates["DEMO_MODE"] = "false"
  }
  if (-not [string]::IsNullOrWhiteSpace($modelB)) {
    $updates["TRUEFOUNDRY_MODEL_B"] = $modelB.Trim()
  }

  Set-EnvKeyPreservingFile -FilePath $EnvPath -Updates $updates
  Remove-Variable secKey, plainKey -ErrorAction SilentlyContinue
  Write-Host "Updated TrueFoundry keys in $EnvPath while preserving all unrelated .env settings." -ForegroundColor Green
}
elseif ($Target -eq "MongoDB") {
  Write-Host "`n=== PolicyPrism Safe MongoDB Atlas .env Updater (Preserves Existing Settings) ===" -ForegroundColor Cyan
  $secUri = Read-Host "Enter MONGODB_URI connection string (typing is hidden)" -AsSecureString
  $plainUri = [Net.NetworkCredential]::new("", $secUri).Password

  if (-not [string]::IsNullOrWhiteSpace($plainUri)) {
    Set-EnvKeyPreservingFile -FilePath $EnvPath -Updates @{ "MONGODB_URI" = $plainUri.Trim() }
    Write-Host "Updated MONGODB_URI in $EnvPath while preserving all other .env settings." -ForegroundColor Green
  }
  Remove-Variable secUri, plainUri -ErrorAction SilentlyContinue
}
