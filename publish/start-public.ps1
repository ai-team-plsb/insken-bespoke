# Serve the AI features of the public GitHub Pages demo from this PC (same pattern as D:\Pepperlabs\KBS\publish\start-public.ps1):
# a public-mode copy of the backend (API only, CORS for the Pages site, rate limited) on port 3001,
# exposed through an ngrok tunnel. OmniRoute is called on localhost and never exposed.
# Your normal local copy on :3000 is separate and unaffected.
#
# Needs OmniRoute running. Run:  powershell -File D:\Pepperlabs\insken\publish\start-public.ps1
# Close the two windows it opens to take the AI offline (the rest of the Pages site keeps working).
#
# Note: a free ngrok account has one domain, shared with the eROY and Graph RAG tunnels - only one of the
# public demos can be online at a time.

$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot '..' | Resolve-Path
$dist = Join-Path $PSScriptRoot 'dist'
$inskenConfig = Join-Path $PSScriptRoot 'ngrok-insken.yml'
$defaultConfig = Join-Path $env:LOCALAPPDATA 'ngrok\ngrok.yml'

try { Invoke-WebRequest -Uri 'http://127.0.0.1:20128' -UseBasicParsing -TimeoutSec 3 | Out-Null }
catch { if (-not $_.Exception.Response) { Write-Warning 'OmniRoute does not answer on :20128 - start it with "omniroute serve" or the AI will report errors.' } }

Start-Process powershell -WorkingDirectory $root -ArgumentList @(
    '-NoExit', '-Command',
    "`$Host.UI.RawUI.WindowTitle = 'INSKEN public API (:3001)'; `$env:PUBLIC_MODE = 'true'; `$env:PORT = '3001'; node server.mjs"
)
Start-Process powershell -ArgumentList @(
    '-NoExit', '-Command',
    "`$Host.UI.RawUI.WindowTitle = 'ngrok: insken-api'; ngrok start --config `"$defaultConfig`" --config `"$inskenConfig`" insken-api"
)

# Wait for the tunnel and read its public address from the agent's local API.
$url = $null
foreach ($i in 1..30) {
    Start-Sleep -Seconds 1
    try {
        $tunnels = (Invoke-RestMethod -Uri 'http://127.0.0.1:4046/api/tunnels' -TimeoutSec 2).tunnels
        $url = ($tunnels | Where-Object { $_.public_url -like 'https://*' } | Select-Object -First 1).public_url
        if ($url) { break }
    } catch { }
}
if (-not $url) {
    Write-Warning 'No tunnel address after 30s. Check the ngrok window (is the eROY or Graph RAG tunnel already using the free domain?).'
    exit 1
}
Write-Host "Tunnel: $url"

# Point the Pages site at the tunnel; publish only if the address changed.
$configJs = Join-Path $dist '__ai\config.js'
$line = "window.INSKEN_API = '$url';  // set by publish/start-public.ps1"
$current = if (Test-Path $configJs) { (Get-Content $configJs -Raw).Trim() } else { '' }
if ($current -ne $line) {
    Set-Content -Path $configJs -Value $line -Encoding utf8
    git -C $dist add __ai/config.js
    git -C $dist commit -q -m "Point AI features at $url"
    git -C $dist push -q
    Write-Host 'Published the new address; GitHub Pages updates in about a minute.'
} else {
    Write-Host 'Address unchanged; nothing to publish.'
}
Write-Host 'AI features are live on https://luqmanhakimmdshani.github.io/insken-prototype-demo/'
