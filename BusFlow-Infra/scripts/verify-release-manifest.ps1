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
$shaPattern = '^[0-9a-f]{40}$'
$gitSha = [string]$m.git_sha
$imageTag = [string]$m.image_tag

if ($gitSha -notmatch $shaPattern) {
  throw "INVALID_GIT_SHA: '$gitSha'"
}
if ($imageTag -notmatch $shaPattern) {
  throw "INVALID_IMAGE_TAG: '$imageTag'"
}
if ($gitSha -ne $imageTag) {
  throw "SHA_MISMATCH: manifest git_sha=$gitSha != image_tag=$imageTag"
}
if (-not [string]::IsNullOrWhiteSpace($ExpectedTag)) {
  if ($ExpectedTag -notmatch $shaPattern) {
    throw "INVALID_EXPECTED_SHA: '$ExpectedTag'"
  }
  if ($gitSha -ne $ExpectedTag -or $imageTag -ne $ExpectedTag) {
    throw "TAG_MISMATCH: manifest=$gitSha/$imageTag expected=$ExpectedTag"
  }
}

$owner = [string]$m.ghcr_owner
$requiredImages = @{
  backend        = 'busflow-backend'
  frontend_user  = 'busflow-frontend-user'
  frontend_admin = 'busflow-frontend-admin'
  landing        = 'busflow-landing'
}
foreach ($kv in $requiredImages.GetEnumerator()) {
  $ref = [string]$m.images.($kv.Key)
  if ([string]::IsNullOrWhiteSpace($ref)) {
    throw "IMAGE_MISSING: $($kv.Key)"
  }
  if (-not [string]::IsNullOrWhiteSpace($owner)) {
    $expectedRef = "ghcr.io/$owner/$($kv.Value):$gitSha"
    if ($ref -ne $expectedRef) {
      throw "IMAGE_VERSION_MISMATCH: $($kv.Key)='$ref' expected='$expectedRef'"
    }
  } elseif (-not $ref.EndsWith("/$($kv.Value):$gitSha")) {
    throw "IMAGE_VERSION_MISMATCH: $($kv.Key)='$ref' does not match '$($kv.Value):$gitSha'"
  }
}

$props = @($m.artifacts.PSObject.Properties)
if ($props.Count -eq 0) {
  throw "MANIFEST_INVALID: empty artifacts"
}

$artifactNames = @($props | ForEach-Object { $_.Name })
$requiredArtifacts = @(
  'BusFlow-Infra/docker-compose.yml',
  'BusFlow-Infra/docker-compose.prod.yml',
  'BusFlow-Infra/nginx/gateway.prod.conf',
  'BusFlow-Infra/postgres/init.sql',
  'BusFlow-Backend/prisma/scripts/preflight.sql',
  'BusFlow-Backend/prisma/scripts/backfill-reschedule-binding.sql',
  'BusFlow-Infra/scripts/migrate-prod.sh',
  'BusFlow-Infra/scripts/migration-runner.js',
  'BusFlow-Infra/scripts/verify-release-manifest.sh'
)
foreach ($req in $requiredArtifacts) {
  if ($artifactNames -notcontains $req) {
    throw "REQUIRED_ARTIFACT_MISSING_FROM_MANIFEST: $req"
  }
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

Write-Output "RELEASE_MANIFEST_VERIFIED=PASS sha=$gitSha tag=$imageTag files=$($props.Count)"
