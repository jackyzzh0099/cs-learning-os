# Console entry point for the live learning workspace on Windows.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$local = if ($env:LEARNING_PROFILE_DIR) { [IO.Path]::GetFullPath($env:LEARNING_PROFILE_DIR) } else { Join-Path $root '.private' }
$credential = Join-Path $local 'cloud-agent.json'
function Get-Worksite([string] $Address) {
    $parsed = $null
    if (![uri]::TryCreate($Address, [UriKind]::Absolute, [ref]$parsed) -or
        !($parsed.Scheme -eq 'https' -or ($parsed.Scheme -eq 'http' -and $parsed.IsLoopback)) -or
        $parsed.AbsolutePath -ne '/' -or $parsed.UserInfo -or $parsed.Query -or $parsed.Fragment) {
        throw 'Use a site root with HTTPS, or a local HTTP loopback URL.'
    }
    return $parsed.GetLeftPart([UriPartial]::Authority)
}
$mode = if ($args.Count) { $args[0] } else { 'configure' }
if ($mode -eq 'configure') {
    Write-Host 'Configure the live CS Learning OS task manager.'
    Write-Host 'In your website, open AI Management and create a token.'
    $site = Get-Worksite ((Read-Host 'Your site root, e.g. http://127.0.0.1:4173').Trim())
    Write-Host 'Save your token in your password manager first.'
    $secure = Read-Host 'Paste the NEW token here (hidden)' -AsSecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
        if ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) -cnotmatch '^[0-9a-f]{64}$') {
            throw 'Expected a 64-character lowercase hexadecimal token.'
        }
        $encrypted = ConvertFrom-SecureString -SecureString $secure
        [void][IO.Directory]::CreateDirectory($local)
        $temp = Join-Path $local ('agent-'+[guid]::NewGuid().ToString('N')+'.tmp')
        try {
            [IO.File]::WriteAllText($temp, (@{url=$site; encrypted=$encrypted} | ConvertTo-Json -Compress))
            [IO.File]::Move($temp, $credential, $true)
        } finally {
            if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) }
        }
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
        $secure.Dispose()
    }
    Write-Host 'Saved encrypted for this Windows account. Checking the online API...'
    $mode = 'check'
}
$nodeFile = Join-Path $local 'node-path.txt'
$nodeProgram = if (Test-Path -LiteralPath $nodeFile -PathType Leaf) { (Get-Content -LiteralPath $nodeFile -Raw).Trim() }
if (!$nodeProgram -or !(Test-Path -LiteralPath $nodeProgram -PathType Leaf)) {
    $nodeProgram = (Get-Command node.exe -ErrorAction Stop).Source
}
if (!(Test-Path -LiteralPath $credential -PathType Leaf)) {
    throw 'Cloud token is not configured. Run cloud-agent.ps1 configure once.'
}
$profile = Get-Content -LiteralPath $credential -Raw | ConvertFrom-Json
$site = Get-Worksite $profile.url
$protectedToken = $profile.encrypted | ConvertTo-SecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($protectedToken)
# Node fetch needs explicit opt-in to use the Windows user's HTTP proxy.
$env:NODE_USE_ENV_PROXY = '1'
$env:NO_PROXY = (@($env:NO_PROXY, 'localhost', '127.0.0.1', '[::1]') | Where-Object { $_ }) -join ','
if (!$env:HTTPS_PROXY) {
    $settings = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings' -ErrorAction SilentlyContinue
    if ($settings.ProxyEnable -and $settings.ProxyServer) {
        $proxy = [string]$settings.ProxyServer
        if ($proxy.Contains('=')) {
            $proxy = ($proxy -split ';' | Where-Object { $_ -match '^https\s*=' } | Select-Object -First 1) -replace '^https\s*=\s*', ''
        }
        if ($proxy) {
            $proxy = $proxy.Trim()
            if ($proxy -notmatch '^[a-z][a-z0-9+.-]*://') { $proxy = 'http://' + $proxy }
            $proxyUrl = $null
            if ([uri]::TryCreate($proxy, [UriKind]::Absolute, [ref]$proxyUrl) -and
                $proxyUrl.Scheme -in @('http','https') -and $proxyUrl.Host -and !$proxyUrl.UserInfo) {
                $env:HTTPS_PROXY = $proxy
            }
        }
    }
}
$previousUrl = $env:LEARNING_URL
$previousToken = $env:LEARNING_TOKEN
try {
    $env:LEARNING_URL = $site
    $env:LEARNING_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    switch ($mode) {
        'mcp' { & $nodeProgram (Join-Path $PSScriptRoot 'mcp.mjs') }
        'cli' {
            if ($args.Count -lt 2) { throw 'Add an operation such as summary or list kind=task.' }
            $cliArgs = $args[1..($args.Count - 1)]
            & $nodeProgram (Join-Path $PSScriptRoot 'cli.mjs') @cliArgs
        }
        'check' { & $nodeProgram (Join-Path $PSScriptRoot 'cli.mjs') summary }
        default { throw 'Use configure, check, cli, or mcp.' }
    }
    exit $LASTEXITCODE
} finally {
    $env:LEARNING_URL = $previousUrl
    $env:LEARNING_TOKEN = $previousToken
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $protectedToken.Dispose()
}