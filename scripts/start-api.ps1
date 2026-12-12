# Starts MySQL, the PHP API server and a Cloudflare quick tunnel.
# Then writes the new tunnel URL into vercel.json and (optionally) pushes it.
#
# Usage:
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\start-api.ps1
#   ... -NoPush        only update the files, do not commit or push
#   ... -Port 8787     change the local PHP port
#
# Run it again any time. It reuses MySQL/PHP if they are already up.

param(
    [int]$Port = 8787,
    [switch]$NoPush,
    [int]$TunnelRetries = 10,
    [int]$DeployWaitSeconds = 240
)

$ErrorActionPreference = 'Stop'

$RepoRoot   = Split-Path -Parent $PSScriptRoot
$StateFile  = Join-Path $PSScriptRoot '.start-api-state.json'
$WorkDir    = Join-Path $env:TEMP 'hatidfile-tunnel'
$ApiRoot    = Join-Path $WorkDir 'apiroot'
$TunnelLog  = Join-Path $WorkDir 'tunnel.log'
$PhpLog     = Join-Path $WorkDir 'php.log'
$MysqlLog   = Join-Path $WorkDir 'mysql.log'
$SiteUrl    = 'https://hatidfile.vercel.app'
$LoginUrl   = "$SiteUrl/api/login.php"
$LoginBody  = '{"username":"admin","password":"admin@123"}'

function Write-Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }
function Write-Ok($msg)   { Write-Host "    $msg" -ForegroundColor Green }
function Write-Warn2($msg){ Write-Host "    $msg" -ForegroundColor Yellow }

function Test-Port([int]$p) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $task = $client.ConnectAsync('127.0.0.1', $p)
        return $task.Wait(700) -and $client.Connected
    } catch { return $false } finally { $client.Dispose() }
}

function Find-Exe([string]$pattern) {
    $hit = Get-ChildItem -Path $pattern -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($hit) { return $hit.FullName }
    return $null
}

# ---------- paths ----------
New-Item -ItemType Directory -Force -Path $WorkDir, $ApiRoot | Out-Null

$PhpExe = Find-Exe 'C:\laragon\bin\php\php-*\php.exe'
if (-not $PhpExe) { throw "php.exe not found under C:\laragon\bin\php" }

$MysqldExe = Find-Exe 'C:\laragon\bin\mysql\mysql-*\bin\mysqld.exe'
$MysqlIni  = Find-Exe 'C:\laragon\bin\mysql\mysql-*\my.ini'

$Cloudflared = Join-Path $WorkDir 'cloudflared.exe'
if (-not (Test-Path $Cloudflared)) {
    $Cloudflared = Find-Exe 'C:\laragon\bin\cloudflared\cloudflared.exe'
}
if (-not (Test-Path $Cloudflared)) {
    throw "cloudflared.exe not found. Put it in $WorkDir or C:\laragon\bin\cloudflared."
}

# ---------- read what this script started last time ----------
# The old tunnel stays up on purpose: if a new one cannot be created, the site keeps working.
$state = $null
if (Test-Path $StateFile) {
    try { $state = Get-Content $StateFile -Raw | ConvertFrom-Json } catch { $state = $null }
}

# ---------- MySQL ----------
Write-Step 'MySQL'
if (Test-Port 3306) {
    Write-Ok 'already running on port 3306'
} else {
    if (-not $MysqldExe) { throw "mysqld.exe not found under C:\laragon\bin\mysql" }
    $mysqldArgs = @('--console')
    if ($MysqlIni) { $mysqldArgs = @("--defaults-file=$MysqlIni") + $mysqldArgs }
    Start-Process -FilePath $MysqldExe -ArgumentList $mysqldArgs -WindowStyle Hidden `
        -RedirectStandardOutput $MysqlLog -RedirectStandardError "$MysqlLog.err" | Out-Null
    $up = $false
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 700
        if (Test-Port 3306) { $up = $true; break }
    }
    if (-not $up) { throw "MySQL did not open port 3306. See $MysqlLog" }
    Write-Ok 'started'
}

# ---------- PHP API server ----------
Write-Step 'PHP API server'
# Keep the served copy in sync with the repo.
$srcApi = Join-Path $RepoRoot 'api'
$dstApi = Join-Path $ApiRoot 'api'
if (Test-Path $dstApi) { Remove-Item $dstApi -Recurse -Force }
Copy-Item $srcApi $dstApi -Recurse -Force
Write-Ok "copied api\ to $dstApi"

$phpPid = $null
if (Test-Port $Port) {
    Write-Ok "port $Port already in use, reusing it"
} else {
    $proc = Start-Process -FilePath $PhpExe `
        -ArgumentList @('-S', "127.0.0.1:$Port", '-t', $ApiRoot) `
        -WindowStyle Hidden -RedirectStandardOutput $PhpLog -RedirectStandardError "$PhpLog.err" `
        -PassThru
    $phpPid = $proc.Id
    $up = $false
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Milliseconds 500
        if (Test-Port $Port) { $up = $true; break }
    }
    if (-not $up) { throw "PHP server did not open port $Port. See $PhpLog" }
    Write-Ok "started on 127.0.0.1:$Port (pid $phpPid)"
}

# ---------- tunnel ----------
Write-Step 'Cloudflare tunnel'
if (Test-Path $TunnelLog) { Remove-Item $TunnelLog -Force }

$tunnelUrl = $null
$cfPid = $null
for ($try = 1; $try -le $TunnelRetries; $try++) {
    $cf = Start-Process -FilePath $Cloudflared `
        -ArgumentList @('tunnel', '--url', "http://127.0.0.1:$Port", '--no-autoupdate', '--logfile', $TunnelLog) `
        -WindowStyle Hidden -RedirectStandardOutput "$TunnelLog.out" -RedirectStandardError "$TunnelLog.err" `
        -PassThru
    $cfPid = $cf.Id

    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Milliseconds 750
        foreach ($f in @($TunnelLog, "$TunnelLog.out", "$TunnelLog.err")) {
            if (-not (Test-Path $f)) { continue }
            $m = Select-String -Path $f -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -AllMatches |
                 ForEach-Object { $_.Matches } | ForEach-Object { $_.Value } | Select-Object -Last 1
            if ($m) { $tunnelUrl = $m; break }
        }
        if ($tunnelUrl) { break }
        if ($cf.HasExited) { break }
    }
    if ($tunnelUrl) { break }

    $reason = 'no URL in the log'
    foreach ($f in @($TunnelLog, "$TunnelLog.out", "$TunnelLog.err")) {
        if (-not (Test-Path $f)) { continue }
        $tail = Get-Content $f -Raw
        if ($tail -match '429') { $reason = 'rate limited (429) by Cloudflare' }
    }
    Write-Warn2 "attempt $try failed: $reason"
    if (-not $cf.HasExited) { Stop-Process -Id $cf.Id -Force -ErrorAction SilentlyContinue }
    if ($try -lt $TunnelRetries) {
        Write-Warn2 'waiting 30 s before the next try'
        Start-Sleep -Seconds 30
    }
}

if (-not $tunnelUrl) {
    throw 'Could not get a tunnel URL (Cloudflare is rate limiting quick tunnels). The old tunnel is still running and vercel.json is unchanged. Run the script again in a few minutes.'
}
Write-Ok "tunnel: $tunnelUrl"

# A new tunnel is up, so the previous one is no longer needed.
if ($state -and $state.cloudflaredPid -and $state.cloudflaredPid -ne $cfPid) {
    $old = Get-Process -Id $state.cloudflaredPid -ErrorAction SilentlyContinue
    if ($old) {
        Stop-Process -Id $state.cloudflaredPid -Force -ErrorAction SilentlyContinue
        Write-Ok "stopped the old tunnel (pid $($state.cloudflaredPid))"
    }
}

# Quick check through the tunnel.
$ok = $false
for ($i = 0; $i -lt 10; $i++) {
    try {
        $r = Invoke-WebRequest -Uri "$tunnelUrl/api/login.php" -Method Post -TimeoutSec 15 `
            -ContentType 'application/json' -Body $LoginBody -UseBasicParsing
        if ($r.StatusCode -eq 200) { $ok = $true; break }
    } catch { }
    Start-Sleep -Seconds 2
}
if ($ok) { Write-Ok 'login through the tunnel returns 200' }
else { Write-Warn2 'login through the tunnel is not 200 yet; check MySQL data and api\config.php' }

# ---------- update vercel.json ----------
Write-Step 'Updating vercel.json'
$files = @((Join-Path $RepoRoot 'vercel.json'), (Join-Path $RepoRoot 'frontend\vercel.json'))
$changed = $false
foreach ($f in $files) {
    if (-not (Test-Path $f)) { continue }
    $text = Get-Content $f -Raw
    $new  = [regex]::Replace($text, 'https://[a-z0-9-]+\.trycloudflare\.com', $tunnelUrl)
    if ($new -ne $text) {
        Set-Content -Path $f -Value $new -NoNewline
        Write-Ok "updated $f"
        $changed = $true
    } else {
        Write-Ok "no change in $f"
    }
}

# ---------- commit and push ----------
if ($changed -and -not $NoPush) {
    Write-Step 'Commit and push'
    Push-Location $RepoRoot
    try {
        git add vercel.json frontend/vercel.json | Out-Null
        git commit -q -m "Point the API rewrite at the current tunnel"
        if ($LASTEXITCODE -ne 0) { throw 'git commit failed' }
        git push -q origin HEAD
        if ($LASTEXITCODE -ne 0) { throw 'git push failed' }
        Write-Ok 'pushed; Vercel will deploy from the commit'
    } finally { Pop-Location }
} elseif ($changed) {
    Write-Warn2 'files updated but not pushed (-NoPush)'
}

# ---------- wait for the live site ----------
if ($changed -and -not $NoPush) {
    Write-Step "Waiting for $LoginUrl to return 200"
    $live = $false
    $deadline = (Get-Date).AddSeconds($DeployWaitSeconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $r = Invoke-WebRequest -Uri $LoginUrl -Method Post -TimeoutSec 20 `
                -ContentType 'application/json' -Body $LoginBody -UseBasicParsing
            if ($r.StatusCode -eq 200) { $live = $true; break }
        } catch { }
        Start-Sleep -Seconds 10
    }
    if ($live) { Write-Ok "live login works: $LoginUrl" }
    else { Write-Warn2 "still not 200 after $DeployWaitSeconds s. Check the Vercel deployment." }
}

# ---------- save state ----------
@{ cloudflaredPid = $cfPid; phpPid = $phpPid; tunnelUrl = $tunnelUrl; startedAt = (Get-Date).ToString('s') } |
    ConvertTo-Json | Set-Content -Path $StateFile

Write-Host ''
Write-Host "Tunnel URL : $tunnelUrl" -ForegroundColor White
Write-Host "Login      : $LoginUrl" -ForegroundColor White
Write-Host "Logs       : $TunnelLog" -ForegroundColor White
Write-Host 'Keep this window closed; the servers run in the background.' -ForegroundColor Gray
