# HatidFile autostart.
# Keeps MySQL, the local PHP API and the Cloudflare tunnel running.
# If the tunnel URL changes, it updates vercel.json, pushes to GitHub and redeploys Vercel.

$ErrorActionPreference = "Continue"
$ProgressPreference = "SilentlyContinue"

$RepoDir     = Split-Path -Parent $PSScriptRoot
$RuntimeDir  = Join-Path $env:LOCALAPPDATA "hatidfile"
$BinDir      = Join-Path $RuntimeDir "bin"
$ApiRoot     = Join-Path $RuntimeDir "apiroot"
$ApiDir      = Join-Path $ApiRoot "api"
$LogDir      = Join-Path $RuntimeDir "logs"
$LogFile     = Join-Path $LogDir "autostart.log"
$StateFile   = Join-Path $RuntimeDir "deployed-url.txt"
$Cloudflared = Join-Path $BinDir "cloudflared.exe"
$PhpExe      = "C:\laragon\bin\php\php-8.3.33-Win32-vs16-x64\php.exe"
$MysqldExe   = "C:\laragon\bin\mysql\mysql-8.4.3-winx64\bin\mysqld.exe"
$MyIni       = "C:\laragon\bin\mysql\mysql-8.4.3-winx64\my.ini"
$SiteUrl     = "https://hatidfile.vercel.app"

foreach ($d in @($BinDir, $ApiRoot, $ApiDir, $LogDir)) {
    if (-not (Test-Path $d)) { New-Item -ItemType Directory -Path $d -Force | Out-Null }
}

function Write-Log([string]$msg) {
    try {
        Add-Content -Path $LogFile -Value ("[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $msg) -Encoding UTF8
    } catch { }
}

# Only one copy of this script runs.
$script:InstanceMutex = New-Object System.Threading.Mutex($false, "Local\HatidFileAutostart")
if (-not $script:InstanceMutex.WaitOne(0)) {
    Write-Log "Another copy is already running. Exit."
    exit 0
}

function Test-Port([string]$target, [int]$port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $iar = $client.BeginConnect($target, $port, $null, $null)
        if (-not $iar.AsyncWaitHandle.WaitOne(1500)) { return $false }
        $client.EndConnect($iar)
        return $true
    } catch {
        return $false
    } finally {
        $client.Close()
    }
}

# Returns true if the URL gives any HTTP response (even 405/401/403).
function Test-Http([string]$url, [int]$timeoutSec = 10) {
    try {
        $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec $timeoutSec
        return ($r.StatusCode -ge 200)
    } catch {
        if ($_.Exception.Response) { return $true }
        return $false
    }
}

function Ensure-Mysql {
    if (Test-Port "127.0.0.1" 3306) { return $true }
    if (-not (Test-Path $MysqldExe)) { Write-Log "mysqld.exe not found: $MysqldExe"; return $false }
    Write-Log "Starting MySQL..."
    $argList = @()
    if (Test-Path $MyIni) { $argList += "--defaults-file=$MyIni" }
    $argList += "--log-error=C:\laragon\data\mysql-8.4\mysqld.log"
    Start-Process -FilePath $MysqldExe -ArgumentList $argList -WorkingDirectory (Split-Path $MysqldExe) -WindowStyle Hidden | Out-Null
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Seconds 1
        if (Test-Port "127.0.0.1" 3306) { Write-Log "MySQL is up."; return $true }
    }
    Write-Log "MySQL did not start in 30 seconds."
    return $false
}

# Copy the latest API files from the repo into the PHP docroot.
function Sync-ApiFiles {
    try {
        $src = Join-Path $RepoDir "api"
        if (Test-Path $src) {
            Get-ChildItem -Path $src -Filter *.php -File | Copy-Item -Destination $ApiDir -Force -ErrorAction SilentlyContinue
        }
    } catch {
        Write-Log ("Sync-ApiFiles error: " + $_.Exception.Message)
    }
}

function Ensure-Php {
    if (Test-Port "127.0.0.1" 8787) { return $true }
    if (-not (Test-Path $PhpExe)) { Write-Log "php.exe not found: $PhpExe"; return $false }
    Write-Log "Starting PHP server on 127.0.0.1:8787..."
    Start-Process -FilePath $PhpExe -ArgumentList @("-S", "127.0.0.1:8787", "-t", $ApiRoot) `
        -WorkingDirectory $ApiRoot -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $LogDir "php.out.log") `
        -RedirectStandardError (Join-Path $LogDir "php.err.log") | Out-Null
    for ($i = 0; $i -lt 15; $i++) {
        Start-Sleep -Seconds 1
        if (Test-Port "127.0.0.1" 8787) { Write-Log "PHP server is up."; return $true }
    }
    Write-Log "PHP server did not start."
    return $false
}

function Stop-Cloudflared {
    Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
}

# Start cloudflared and return the new public URL, or $null.
function Start-Tunnel {
    if (-not (Test-Path $Cloudflared)) { Write-Log "cloudflared.exe not found: $Cloudflared"; return $null }
    Stop-Cloudflared
    $out = Join-Path $LogDir "cloudflared.out.log"
    $err = Join-Path $LogDir "cloudflared.err.log"
    Remove-Item $out, $err -Force -ErrorAction SilentlyContinue
    Write-Log "Starting Cloudflare tunnel..."
    Start-Process -FilePath $Cloudflared -ArgumentList @("tunnel", "--url", "http://127.0.0.1:8787", "--no-autoupdate") `
        -WorkingDirectory $BinDir -WindowStyle Hidden `
        -RedirectStandardOutput $out -RedirectStandardError (Join-Path $LogDir "cloudflared.stderr.log") | Out-Null
    $url = $null
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Seconds 2
        foreach ($f in @($err, $out, (Join-Path $LogDir "cloudflared.stderr.log"))) {
            if (Test-Path $f) {
                $m = Select-String -Path $f -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" -AllMatches -ErrorAction SilentlyContinue | Select-Object -Last 1
                if ($m) { $url = ($m.Matches | Select-Object -Last 1).Value; break }
            }
        }
        if ($url) { break }
        if (-not (Get-Process cloudflared -ErrorAction SilentlyContinue)) { Write-Log "cloudflared exited early."; break }
    }
    if (-not $url) { Write-Log "Could not read the tunnel URL from the log."; return $null }
    Write-Log "Tunnel URL: $url"
    # Wait until the tunnel answers through Cloudflare.
    for ($i = 0; $i -lt 30; $i++) {
        if (Test-Http "$url/api/login.php") { Write-Log "Tunnel is answering."; return $url }
        Start-Sleep -Seconds 2
    }
    Write-Log "Tunnel did not answer in 60 seconds. Will restart it."
    Stop-Cloudflared
    return $null
}

function Update-VercelConfig([string]$url) {
    $changed = $false
    foreach ($rel in @("vercel.json", "frontend\vercel.json")) {
        $p = Join-Path $RepoDir $rel
        if (-not (Test-Path $p)) { continue }
        $text = [System.IO.File]::ReadAllText($p)
        $new = [System.Text.RegularExpressions.Regex]::Replace($text, "https://[a-z0-9-]+\.trycloudflare\.com", $url)
        if ($new -ne $text) {
            [System.IO.File]::WriteAllText($p, $new, (New-Object System.Text.UTF8Encoding($false)))
            $changed = $true
            Write-Log "Updated $rel"
        }
    }
    return $changed
}

function Get-GitExe {
    $p = "C:\Program Files\Git\cmd\git.exe"
    if (Test-Path $p) { return $p }
    return "git"
}

function Commit-AndPush {
    $git = Get-GitExe
    $env:GIT_TERMINAL_PROMPT = "0"
    & $git -C $RepoDir add vercel.json frontend/vercel.json *>> $LogFile
    & $git -C $RepoDir diff --cached --quiet
    if ($LASTEXITCODE -ne 0) {
        & $git -C $RepoDir commit -m "Point the API rewrite at the current tunnel" *>> $LogFile
    }
    & $git -C $RepoDir push origin main *>> $LogFile
    if ($LASTEXITCODE -ne 0) { Write-Log "git push failed. Will retry."; return $false }
    Write-Log "GitHub repo is in sync."
    return $true
}

function Deploy-Vercel {
    $vercel = Join-Path $env:APPDATA "npm\vercel.cmd"
    if (-not (Test-Path $vercel)) { $vercel = "vercel.cmd" }
    Write-Log "Deploying to Vercel..."
    Push-Location (Join-Path $RepoDir "frontend")
    $code = 1
    try {
        & $vercel --prod --yes *>> $LogFile
        $code = $LASTEXITCODE
    } catch {
        Write-Log ("Deploy error: " + $_.Exception.Message)
    } finally {
        Pop-Location
    }
    if ($code -eq 0) { Write-Log "Vercel deploy OK."; return $true }
    Write-Log "Vercel deploy failed (exit $code). Will retry."
    return $false
}

function Test-SiteLogin {
    try {
        $body = '{"username":"admin","password":"admin@123"}'
        $r = Invoke-WebRequest -Uri "$SiteUrl/api/login.php" -Method Post -ContentType "application/json" `
            -Headers @{ Origin = $SiteUrl } -Body $body -UseBasicParsing -TimeoutSec 30
        return ($r.StatusCode -eq 200)
    } catch {
        return $false
    }
}

function Apply-Url([string]$url) {
    $changed = Update-VercelConfig $url
    $pushed = Commit-AndPush
    $deployed = ""
    if (Test-Path $StateFile) { $deployed = (Get-Content $StateFile -Raw).Trim() }
    if ($deployed -eq $url -and -not $changed -and $pushed) {
        Write-Log "Vercel already deployed with $url."
        return $true
    }
    if (-not (Deploy-Vercel)) { return $false }
    Set-Content -Path $StateFile -Value $url -Encoding ASCII
    Start-Sleep -Seconds 5
    for ($i = 0; $i -lt 3; $i++) {
        if (Test-SiteLogin) { Write-Log "Live login check: 200 OK."; return $true }
        Start-Sleep -Seconds 10
    }
    Write-Log "Deploy finished, but the live login check did not return 200."
    return $true
}

# Make sure we start with a fresh tunnel of our own.
Stop-Cloudflared
$tunnelUrl = $null
$tunnelFails = 0

Write-Log "=== HatidFile autostart started (PID $PID) ==="

while ($true) {
    try {
        Ensure-Mysql | Out-Null
        Sync-ApiFiles
        if (-not (Test-Port "127.0.0.1" 8787)) {
            Ensure-Php | Out-Null
        }

        $cf = Get-Process cloudflared -ErrorAction SilentlyContinue
        if (-not $cf -or -not $tunnelUrl) {
            $tunnelUrl = Start-Tunnel
            $tunnelFails = 0
            if ($tunnelUrl) {
                if (-not (Apply-Url $tunnelUrl)) { $tunnelUrl = $null }
            }
        } else {
            if (Test-Http "$tunnelUrl/api/login.php") {
                $tunnelFails = 0
            } else {
                $tunnelFails++
                Write-Log "Tunnel health check failed ($tunnelFails/3)."
                if ($tunnelFails -ge 3) {
                    Write-Log "Tunnel is dead. Restarting it."
                    $tunnelUrl = $null
                    $tunnelFails = 0
                    Stop-Cloudflared
                }
            }
        }
    } catch {
        Write-Log ("Loop error: " + $_.Exception.Message)
    }
    Start-Sleep -Seconds 30
}
