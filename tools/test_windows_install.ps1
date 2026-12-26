# Run only on disposable hosted machines. Do not touch a developer's installation.
param([Parameter(Mandatory)][ValidateSet('clean', 'upgrade')][string]$Scenario)
$ErrorActionPreference = 'Stop'
if (!$IsWindows -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_ACTIONS -ne 'true') {
    throw 'Requires a disposable GitHub-hosted Windows runner.'
}
$profileRoot = Join-Path $env:APPDATA 'KALKI'
$installRoot = Join-Path $env:RUNNER_TEMP 'KALKI Install'
$exe = Join-Path $installRoot 'KALKI.exe'
if ((Test-Path $profileRoot) -or (Test-Path $installRoot) -or (Get-Process KALKI -ErrorAction SilentlyContinue)) {
    throw 'Expected a fresh runner.'
}
$version = (Get-Content desktop/package.json -Raw | ConvertFrom-Json).version
$filename = "KALKI-$version-win-x64.exe"
$installer = (Resolve-Path "release-assets/$filename").Path
$expected = Get-Content release-assets/SHA256SUMS.txt | Where-Object { $_.EndsWith("  $filename") }
if ($expected -ne "$((Get-FileHash $installer).Hash.ToLowerInvariant())  $filename") {
    throw 'Installer checksum mismatch.'
}

function Install-KalkiPackage([string]$Package, [string]$ExpectedVersion) {
    # NSIS requires /D to be last and unquoted, including for paths with spaces.
    $proc = Start-Process -FilePath $Package -ArgumentList "/S /currentuser /D=$installRoot" -WindowStyle Hidden -PassThru -Wait
    if ($proc.ExitCode -ne 0) { throw "Installer exited with $($proc.ExitCode)" }
    $actual = (Get-Item -LiteralPath $exe).VersionInfo.ProductVersion
    # Windows PE product versions can include a fourth zero revision.
    if ($actual -notin @($ExpectedVersion, "$ExpectedVersion.0")) { throw "Expected $ExpectedVersion, found $actual" }
    if (!(Test-Path "$installRoot/resources/app.asar")) { throw 'Missing packaged desktop.' }
    Write-Host "Installed $actual"
}

function Test-KalkiLaunch {
    $process = Start-Process -FilePath $exe -ArgumentList '--disable-gpu' -WindowStyle Hidden -PassThru
    try {
        $deadline = (Get-Date).AddSeconds(100)
        do {
            Start-Sleep -Seconds 2
            if ($process.HasExited) { throw "Desktop exited with $($process.ExitCode)" }
            $server = Get-Process KALKI_Server -ErrorAction SilentlyContinue |
                Where-Object { $_.Path -eq "$installRoot\resources\sidecar\KALKI_Server.exe" } |
                Select-Object -First 1
            if (!$server) { continue }
            $socket = Get-NetTCPConnection -State Listen -OwningProcess $server.Id -ErrorAction SilentlyContinue |
                Where-Object LocalAddress -eq '127.0.0.1' | Select-Object -First 1
            if (!$socket) { continue }
            $tokenFile = "$profileRoot/data/api_token.txt"
            if (!(Test-Path $tokenFile)) { continue }
            $headers = @{ 'X-KALKI-Token' = (Get-Content $tokenFile -Raw).Trim() }
            try {
                $status = Invoke-RestMethod "http://127.0.0.1:$($socket.LocalPort)/api/status" -Headers $headers -TimeoutSec 5
            } catch { continue }
            if ($null -ne $status -and !$process.HasExited) {
                Write-Host 'Signed-out desktop remained running and installed engine returned status.'
                return
            }
        } while ((Get-Date) -lt $deadline)
        throw 'Installed desktop or engine failed startup.'
    } finally {
        # Stop only this test's process tree before running the second installer.
        if (!$process.HasExited) { $process.Kill($true); $process.WaitForExit() }
        Start-Sleep -Seconds 3
    }
}

if ($Scenario -eq 'upgrade') {
    $previous = Join-Path $env:RUNNER_TEMP 'previous.exe'
    Invoke-WebRequest 'https://github.com/Maher-Bhatt/kalki-releases/releases/download/v2.4.6/KALKI-2.4.6-win-x64.exe' -OutFile $previous
    if ((Get-FileHash $previous).Hash -ne 'acb1c1731de7fdea76dd58c718d5eed1764a46977065c27a9b1bea95121fda4e') {
        throw 'Unexpected 2.4.6 installer.'
    }
    Install-KalkiPackage $previous '2.4.6'
    Test-KalkiLaunch
    $marker = "$profileRoot/desktop/upgrade-check.txt"
    Set-Content -LiteralPath $marker -Value 'preserve-me'
    $oldTokenHash = (Get-FileHash "$profileRoot/data/api_token.txt").Hash
}
Install-KalkiPackage $installer $version
if ($Scenario -eq 'upgrade') {
    if ((Get-Content $marker) -ne 'preserve-me' -or (Get-FileHash "$profileRoot/data/api_token.txt").Hash -ne $oldTokenHash) {
        throw 'Upgrade lost existing profile data.'
    }
}
Test-KalkiLaunch
if ($Scenario -eq 'upgrade' -and (Get-Content $marker) -ne 'preserve-me') { throw 'Profile lost on relaunch.' }
Write-Host "Passed $Scenario for $filename ($((Get-FileHash $installer).Hash))"
