# Fail before publishing any artifacts. Store distribution has its own signing flow.
$ErrorActionPreference = 'Stop'
$desktop = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath (Join-Path $desktop 'package.json') -Raw | ConvertFrom-Json).version
$dist = Join-Path $desktop "dist/$version"
$expected = $env:KALKI_WINDOWS_PUBLISHER
if ([string]::IsNullOrWhiteSpace($expected)) { throw 'Configure KALKI_WINDOWS_PUBLISHER with the signing certificate common name.' }
foreach ($file in @("KALKI-$version-win-x64.exe", "KALKI-$version-win-x64.msi", 'win-unpacked/KALKI.exe')) {
    $signature = Get-AuthenticodeSignature -LiteralPath (Join-Path $dist $file)
    if ($signature.Status -ne 'Valid' -or !$signature.TimeStamperCertificate) { throw "Invalid or untimestamped signature on $file" }
    $publisher = $signature.SignerCertificate.GetNameInfo([System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName, $false)
    if ($publisher -cne $expected -or $signature.SignerCertificate.Subject -eq $signature.SignerCertificate.Issuer) {
        throw "Unapproved Windows publisher on $file"
    }
}
Push-Location -LiteralPath $desktop
try {
    node -e "const y=require('js-yaml').load(require('fs').readFileSync(process.argv[1],'utf8')); const p=[].concat(y.publisherName); if(p.length!==1 || p[0]!==process.env.KALKI_WINDOWS_PUBLISHER || y.provider!=='generic' || y.url!=='https://www.getkalki.xyz/updates')process.exit(1)" (Join-Path $dist 'win-unpacked/resources/app-update.yml')
    if ($LASTEXITCODE -ne 0) { throw 'Updater metadata does not match the approved publisher and feed.' }
} finally {
    Pop-Location
}
