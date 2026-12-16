#Requires -Version 7
param(
  [Parameter(Mandatory)][string]$KeyPath,
  [Parameter(Mandatory)][ValidatePattern('^[a-zA-Z0-9_-]{30,100}$')][string]$SpreadsheetId,
  [Parameter(Mandatory)][ValidatePattern('^https://cs-learning-os-sheets-probe\.[a-z0-9-]+\.workers\.dev$')][string]$WorkerUrl,
  [string]$Wrangler = 'wrangler'
)
$ErrorActionPreference = 'Stop'
$path = (Resolve-Path -LiteralPath $KeyPath).ProviderPath
$root = (Resolve-Path "$PSScriptRoot/..").ProviderPath
if ($path.StartsWith($root + [IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) {
  throw 'Keep the service account key outside this repository.'
}
try {
  $account = Get-Content -Raw -LiteralPath $path | ConvertFrom-Json
} catch { throw 'Cannot read service account JSON.' }
if ($account.type -ne 'service_account' -or $account.client_email -notmatch '@[a-z0-9-]+\.iam\.gserviceaccount\.com$' -or
    $account.private_key -notlike '-----BEGIN PRIVATE KEY-----*') { throw 'Invalid service account.' }
$secret = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$config = @{
  secret=$secret
  spreadsheet=$SpreadsheetId
  client_email=$account.client_email
  private_key=$account.private_key
} | ConvertTo-Json -Compress
# Pipe via stdin. No secret values in arguments, files, or console output.
$previousLog = $env:WRANGLER_LOG
try {
  $env:WRANGLER_LOG = 'none'
  $config | & $Wrangler secret put PROBE_CONFIG --config "$PSScriptRoot/wrangler.jsonc" *> $null
  if ($LASTEXITCODE -ne 0) { throw 'Cloudflare Secret upload failed.' }
} finally {
  $env:WRANGLER_LOG = $previousLog
  $account = $config = $null
}
foreach ($attempt in 1..6) {
  Start-Sleep -Seconds 3
  try {
    $response = Invoke-WebRequest -Method Post -Uri "$WorkerUrl/verify" -MaximumRedirection 0 -SkipHttpErrorCheck -TimeoutSec 30 -Headers @{Authorization="Bearer $secret"}
  } catch { throw 'Request failed. Check D2 before retrying.' }
  if ($response.StatusCode -eq 404) { continue }
  try { $result = ($response.Content | ConvertFrom-Json).result } catch { throw 'Unexpected response.' }
  if ($result -ceq 'VERIFIED') { Write-Output 'VERIFIED'; return }
  if ($result -cmatch '^(ALREADY_ACKNOWLEDGED|AUTH_FAILED|SIGN_OR_FETCH_ERROR|INPUT_MISMATCH|VERIFY_FAILED|PROBE_ERROR|(READ|WRITE|RECHECK)_[0-9]{3})$') {
    throw "Probe stopped: $result"
  }
  throw 'Unexpected response.'
}
throw 'Worker configuration not active. Check the deployment.'
