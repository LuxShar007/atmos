param(
  [switch]$SkipBuild,
  [switch]$ValidateManifestOnly
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$PkgJson = Get-Content (Join-Path $RepoRoot "package.json") -Raw | ConvertFrom-Json
$BaseVersion = ($PkgJson.version -replace '-.*$', '').Trim()
if ($BaseVersion -notmatch '^\d+\.\d+\.\d+$') {
  throw "Expected 3-part SemVer in package.json, got: $($PkgJson.version)"
}
$MsixVersion = "$BaseVersion.0"

$ManifestTemplate = Join-Path $RepoRoot "msix\AppxManifest.xml"
if (-not (Test-Path $ManifestTemplate)) {
  throw "Missing msix/AppxManifest.xml"
}

[xml]$Xml = Get-Content $ManifestTemplate -Raw
$Identity = $Xml.Package.Identity
if ($Identity.Name -ne "A5mosStudio.Atmos-DesktopSetup") {
  throw "Identity.Name mismatch: $($Identity.Name)"
}
if ($Identity.Publisher -ne "CN=1734CE23-E4F3-40C6-8C9B-6AB76EAF7E48") {
  throw "Identity.Publisher mismatch: $($Identity.Publisher)"
}
if ($Xml.Package.Properties.DisplayName -ne "Atmos - Desktop Setup") {
  throw "DisplayName mismatch: $($Xml.Package.Properties.DisplayName)"
}
if ($Xml.Package.Properties.PublisherDisplayName -ne "A5mos Studio") {
  throw "PublisherDisplayName mismatch: $($Xml.Package.Properties.PublisherDisplayName)"
}

foreach ($rel in @("StoreLogo.png", "Square44x44Logo.png", "Square150x150Logo.png", "Wide310x150Logo.png")) {
  $assetPath = Join-Path $RepoRoot "msix\Assets\$rel"
  if (-not (Test-Path $assetPath)) {
    throw "Missing Store asset: $assetPath"
  }
}

Write-Output "MSIX manifest & assets validated (Identity=$($Identity.Name), Version=$MsixVersion)."
if ($ValidateManifestOnly) {
  return
}

if (-not $SkipBuild) {
  Push-Location $RepoRoot
  try {
    npx tauri build --no-bundle --config msix/tauri.msix.conf.json -- --no-default-features --features msix-store
    if ($LASTEXITCODE -ne 0) {
      throw "Tauri MSIX build failed with exit code $LASTEXITCODE"
    }
  } finally {
    Pop-Location
  }
}

$ExePath = Join-Path $RepoRoot "src-tauri\target\release\atmos-desktop.exe"
if (-not (Test-Path $ExePath)) {
  throw "Missing compiled Store binary: $ExePath"
}

$StagingDir = Join-Path $RepoRoot "msix\staging"
if (Test-Path $StagingDir) {
  Remove-Item $StagingDir -Recurse -Force
}
New-Item -ItemType Directory -Path (Join-Path $StagingDir "Assets") -Force | Out-Null
Copy-Item $ExePath (Join-Path $StagingDir "atmos-desktop.exe")
Copy-Item (Join-Path $RepoRoot "msix\Assets\*.png") (Join-Path $StagingDir "Assets\")

$Xml.Package.Identity.Version = $MsixVersion
$Xml.Save((Join-Path $StagingDir "AppxManifest.xml"))

$MakeAppx = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin" -Recurse -Filter "makeappx.exe" -ErrorAction SilentlyContinue |
  Where-Object { $_.FullName -match "\\x64\\makeappx\.exe$" } |
  Sort-Object FullName -Descending |
  Select-Object -First 1 -ExpandProperty FullName

if (-not $MakeAppx) {
  $cmd = Get-Command makeappx.exe -ErrorAction SilentlyContinue
  if ($cmd) { $MakeAppx = $cmd.Source }
}

$OutMsix = Join-Path $RepoRoot "msix\Atmos-DesktopSetup_${MsixVersion}_x64.msix"
if ($MakeAppx) {
  & $MakeAppx pack /o /d $StagingDir /p $OutMsix
  if ($LASTEXITCODE -ne 0) {
    throw "makeappx.exe failed with exit code $LASTEXITCODE"
  }

  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [System.IO.Compression.ZipFile]::OpenRead($OutMsix)
  try {
    $entries = $zip.Entries | ForEach-Object { $_.FullName }
    foreach ($req in @("atmos-desktop.exe", "AppxManifest.xml", "Assets/StoreLogo.png", "Assets/Square44x44Logo.png", "Assets/Square150x150Logo.png", "Assets/Wide310x150Logo.png")) {
      if ($entries -notcontains $req) {
        throw "MSIX archive missing required entry: $req"
      }
    }
    foreach ($forbidden in $entries) {
      if ($forbidden -match '(Atmos-Setup\.exe|atmos-setup\.exe|\.pdb$|\.pfx$|\.env)') {
        throw "MSIX archive contains forbidden file: $forbidden"
      }
    }
    Write-Output "Verified MSIX archive entries ($($entries.Count) files, no installer/secrets/PDBs)."
  } finally {
    $zip.Dispose()
  }

  Write-Output "Built MSIX package: $OutMsix"
} else {
  throw "Windows SDK makeappx.exe (x64) not found on this machine. Staging directory is ready at $StagingDir."
}
