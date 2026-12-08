# Builds the Chrome Web Store upload: dist\blockbull-<version>.zip
# Only the files the extension needs go in (no tests, docs, scripts, assets or git data).
# Usage (PowerShell, from the project folder):  .\scripts\package.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# 1. Tests must pass before packaging
node --test "tests/*.test.js" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Tests failed: not packaging.' }

$manifest = Get-Content manifest.json -Raw -Encoding UTF8 | ConvertFrom-Json
$version = $manifest.version
$include = @('manifest.json', 'LICENSE', '_locales', 'src', 'popup', 'options', 'blocked', 'resources', 'icons', 'rules')

# 2. Safety scan: nothing personal or secret may ship
$files = foreach ($p in $include) { Get-ChildItem $p -Recurse -File -ErrorAction Stop }
# rules/ holds the generated filter lists (third-party URLs like "?apikey="): only our own code is scanned
$text = $files | Where-Object { $_.Extension -in '.js', '.json', '.html', '.css' -and $_.FullName -notlike (Join-Path $root 'rules\*') }
$bad = $text | Select-String -Pattern '(?i)(C:\\Users\\|@gmail\.|password\s*[:=]|api[_-]?key|secret\s*[:=]|Bearer |auth-token|console\.(log|debug))'
if ($bad) { $bad | ForEach-Object { Write-Host "$($_.Path):$($_.LineNumber): $($_.Line.Trim())" }; throw 'Blocked: personal data, secret or debug log found.' }

# 3. Zip with forward slashes (Compress-Archive in Windows PowerShell 5.1 writes backslashes,
#    which the Chrome Web Store rejects)
New-Item -ItemType Directory -Force dist | Out-Null
$zip = Join-Path $root "dist\blockbull-$version.zip"
if (Test-Path $zip) { Remove-Item -LiteralPath $zip }
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
# The store build leaves out declarativeNetRequestFeedback: it only powers the request log, and browsers
# only give that log to extensions loaded by hand (developer mode). The copy in this folder keeps it.
$storeManifest = (Get-Content manifest.json -Raw -Encoding UTF8) -replace '(?m)^\s*"declarativeNetRequestFeedback",\r?\n', ''
if ($storeManifest -match 'declarativeNetRequestFeedback') { throw 'Could not drop declarativeNetRequestFeedback from the store manifest.' }
$null = $storeManifest | ConvertFrom-Json # still valid JSON
$archive = [System.IO.Compression.ZipFile]::Open($zip, 'Create')
try {
  foreach ($f in $files) {
    $rel = $f.FullName.Substring($root.Length + 1).Replace('\', '/')
    if ($rel -eq 'manifest.json') {
      $w = New-Object System.IO.StreamWriter(($archive.CreateEntry($rel, 'Optimal')).Open(), (New-Object System.Text.UTF8Encoding($false)))
      try { $w.Write($storeManifest) } finally { $w.Dispose() }
      continue
    }
    [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $f.FullName, $rel, 'Optimal')
  }
} finally { $archive.Dispose() }

$kb = [math]::Round((Get-Item $zip).Length / 1KB, 1)
Write-Host "OK: $zip ($($files.Count) files, $kb KB)"
