[CmdletBinding()]
param(
    [string] $MsixPath,
    [string] $SignToolPath,
    [switch] $Offline
)

$ErrorActionPreference = 'Stop'

$storeDir = Split-Path -Parent $PSScriptRoot
if (-not $MsixPath) {
    $MsixPath = Join-Path $storeDir 'output\KALKI.msix'
}
$sourcePackage = Get-Item -LiteralPath $MsixPath
if ($sourcePackage.PSIsContainer -or $sourcePackage.Extension -ne '.msix') {
    throw 'Provide the path to the unsigned KALKI MSIX.'
}

if (-not $SignToolPath) {
    $sdkBins = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
    $SignToolPath = Get-ChildItem -Path "$sdkBins\*\x64\signtool.exe" |
        Sort-Object -Property FullName -Descending |
        Select-Object -First 1 -ExpandProperty FullName
}
if (-not $SignToolPath -or -not (Test-Path -LiteralPath $SignToolPath -PathType Leaf)) {
    throw 'Install the Windows SDK signing tools or provide -SignToolPath.'
}
$SignToolPath = (Resolve-Path -LiteralPath $SignToolPath).ProviderPath

[xml] $manifest = Get-Content -LiteralPath (Join-Path $storeDir 'AppxManifest.xml') -Raw
[xml] $sandbox = Get-Content -LiteralPath (Join-Path $storeDir 'test_kalki_sandbox.wsb') -Raw
$sandboxDir = Join-Path $storeDir ("output\sandbox-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $sandboxDir -Force | Out-Null
$testPackage = Join-Path $sandboxDir 'KALKI.msix'
$publicCertificate = Join-Path $sandboxDir 'KalkiTestCert.cer'
$sandboxConfig = Join-Path $sandboxDir 'test_kalki_sandbox.wsb'
$cert = $null

try {
    Copy-Item -LiteralPath $sourcePackage.FullName -Destination $testPackage
    $cert = New-SelfSignedCertificate -Type Custom -Subject $manifest.Package.Identity.Publisher `
        -KeyUsage DigitalSignature -FriendlyName 'KALKI Sandbox Test Cert' `
        -CertStoreLocation 'Cert:\CurrentUser\My' -KeyExportPolicy NonExportable `
        -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
    & $SignToolPath sign /fd SHA256 /s My /sha1 $cert.Thumbprint $testPackage | Out-Host
    if ($LASTEXITCODE -ne 0) {
        throw "SignTool exited with code $LASTEXITCODE."
    }
    Export-Certificate -Cert $cert -FilePath $publicCertificate | Out-Null

    $sandbox.Configuration.MappedFolders.MappedFolder.HostFolder = $sandboxDir
    if ($Offline) { $sandbox.Configuration.Networking = 'Disable' }
    $sandbox.Save($sandboxConfig)
} catch {
    Remove-Item -LiteralPath $sandboxDir -Recurse -Force
    throw
} finally {
    if ($cert) {
        Remove-Item -LiteralPath "Cert:\CurrentUser\My\$($cert.Thumbprint)" -DeleteKey
    }
}

Write-Output $sandboxConfig
