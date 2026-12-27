<#
.SYNOPSIS
    Master build script -- runs the full MSIX pipeline end-to-end.
#>
param(
    [switch]$SkipBuild,
    [switch]$Sign
)

$ErrorActionPreference = "Stop"
$StoreDir    = (Get-Item (Split-Path -Parent $MyInvocation.MyCommand.Path)).FullName
$ProjectRoot = (Get-Item (Split-Path -Parent $StoreDir)).FullName
$ScriptsDir  = Join-Path $StoreDir "scripts"

Write-Host ""
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  KALKI -- Microsoft Store MSIX Build Pipeline (v2)" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Pipeline:"
Write-Host "    Sidecar + Electron v2 (win-unpacked)" -ForegroundColor DarkGray
Write-Host "    -> Create MSIX Layout -> AppxManifest" -ForegroundColor DarkGray
Write-Host "    -> Package MSIX -> Validate Package" -ForegroundColor DarkGray
Write-Host ""

$startTime = Get-Date

if (-not $SkipBuild) {
    Write-Host "Pipeline 1 of 4: Building Python sidecar and Electron v2 unpacked app..." -ForegroundColor Yellow
    $py = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
    if (-not (Test-Path $py)) { $py = "python" }
    & $py (Join-Path $ProjectRoot "tools\build_sidecar.py")
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Sidecar build failed." -ForegroundColor Red
        exit 1
    }
    npm --prefix (Join-Path $ProjectRoot "desktop") run build
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Electron Vite build failed." -ForegroundColor Red
        exit 1
    }
    Push-Location (Join-Path $ProjectRoot "desktop")
    try {
        npx electron-builder --win --x64 --dir --publish never
        if ($LASTEXITCODE -ne 0) {
            Write-Host "ERROR: electron-builder unpacked directory build failed." -ForegroundColor Red
            exit 1
        }
    } finally {
        Pop-Location
    }
    Write-Host ""
} else {
    Write-Host "Pipeline 1 of 4: Skipped (reusing desktop/dist/win-unpacked)." -ForegroundColor DarkGray
    Write-Host ""
}

Write-Host "Pipeline 2 of 4: Assembling MSIX package..." -ForegroundColor Yellow
& powershell -ExecutionPolicy Bypass -File (Join-Path $ScriptsDir "package.ps1")
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Package step failed." -ForegroundColor Red
    exit 1
}
Write-Host ""

if ($Sign) {
    Write-Host "Pipeline 3 of 4: Signing for local testing..." -ForegroundColor Yellow
    & powershell -ExecutionPolicy Bypass -File (Join-Path $ScriptsDir "sign.ps1")
    Write-Host ""
} else {
    Write-Host "Pipeline 3 of 4: Skipped signing (use -Sign for local sideload testing)." -ForegroundColor DarkGray
    Write-Host ""
}

Write-Host "Pipeline 4 of 4: Validating package..." -ForegroundColor Yellow
& powershell -ExecutionPolicy Bypass -File (Join-Path $ScriptsDir "validate.ps1")
if ($LASTEXITCODE -ne 0) {
    throw "MSIX validation failed (exit $LASTEXITCODE)."
}
Write-Host ""

$elapsed = (Get-Date) - $startTime
Write-Host "========================================================" -ForegroundColor Green
Write-Host ("  Pipeline complete in " + [math]::Round($elapsed.TotalMinutes, 1) + " minutes.") -ForegroundColor Green
Write-Host "========================================================" -ForegroundColor Green
