param(
  [Parameter(Mandatory = $true)]
  [string]$ManifestPath,
  [string]$ReleaseRoot = (Split-Path -Parent $ManifestPath),
  [string]$ExpectedTag = ""
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path $ManifestPath)) {
  throw "MANIFEST_MISSING: $ManifestPath"
}

$m = Get-Content $ManifestPath -Raw | ConvertFrom-Json
if ([string]::IsNullOrWhiteSpace($m.image_tag)) {
  throw "MANIFEST_INVALID: missing image_tag"
}
if (-not [string]::IsNullOrWhiteSpace($ExpectedTag) -and $m.image_tag -ne $ExpectedTag) {
  throw "TAG_MISMATCH: manifest=$($m.image_tag) expected=$ExpectedTag"
}

$props = @($m.artifacts.PSObject.Properties)
if ($props.Count -eq 0) {
  throw "MANIFEST_INVALID: empty artifacts"
}

foreach ($p in $props) {
  $rel = $p.Name
  $expectedSha = $p.Value.ToLowerInvariant()
  $lower = $rel.ToLowerInvariant()
  if ($lower -match '(\.env|\.pem|\.key)$') {
    throw "FORBIDDEN_SECRET_IN_MANIFEST: $rel"
  }
  $full = Join-Path $ReleaseRoot ($rel -replace '/', '\')
  if (-not (Test-Path $full)) {
    throw "ARTIFACT_MISSING: $rel"
  }
  $actualSha = (Get-FileHash -Algorithm SHA256 -Path $full).Hash.ToLowerInvariant()
  if ($actualSha -ne $expectedSha) {
    throw "CHECKSUM_MISMATCH: $rel expected=$expectedSha actual=$actualSha"
  }
}

Write-Output "RELEASE_MANIFEST_VERIFIED=PASS tag=$($m.image_tag) files=$($props.Count)"
