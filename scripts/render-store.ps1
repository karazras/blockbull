# Renders the icons and the Chrome Web Store images from the SVG/HTML sources in assets/.
# Usage (PowerShell, from the project folder):  .\scripts\render-store.ps1
param([string]$Browser = "C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe")
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
New-Item -ItemType Directory -Force store-images | Out-Null

foreach ($n in 16, 32, 48) { node scripts\render.js $Browser assets\icon.html "icons\icon$n.png" $n $n 1 }
# the 128 px icon keeps a 16 px empty border, as the Chrome Web Store asks
node scripts\render.js $Browser assets\icon-store.html icons\icon128.png 128 128 1
node scripts\render.js $Browser assets\store\promo.html store-images\promo-440x280.png 440 280 1
node scripts\render.js $Browser assets\store\shot.html store-images\screenshot-en-1280x800.png 1280 800 1

# Spanish screenshot: same page with the Spanish texts forced on
$es = Join-Path $root 'assets\store\shot-es.tmp.html'
$html = [IO.File]::ReadAllText((Join-Path $root 'assets\store\shot.html'), [Text.Encoding]::UTF8)
[IO.File]::WriteAllText($es, $html.Replace("get('lang') === 'es'", "get('lang') === 'es' || true"), (New-Object Text.UTF8Encoding $false))
try { node scripts\render.js $Browser $es store-images\screenshot-es-1280x800.png 1280 800 1 }
finally { Remove-Item -LiteralPath $es -ErrorAction SilentlyContinue }
