param(
  [string]$DatabaseUrl = $env:DATABASE_URL,
  [string]$ExpectedDbName = $env:EXPECTED_DB_NAME,
  [string]$DockerNetwork = $env:DOCKER_NETWORK,
  [string]$MigrateImage = $(if ($env:MIGRATE_IMAGE) { $env:MIGRATE_IMAGE } else { 'busflow-api-prod:latest' }),
  [int]$LockKey = 847291042,
  [int]$LockHoldSeconds = 0,
  [switch]$RunMigrate,
  [switch]$RunBackfill
)

$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($DatabaseUrl)) {
  throw "DATABASE_URL is required (pass -DatabaseUrl or set env:DATABASE_URL; hardcoded credentials are forbidden)."
}

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$RunnerJs = Join-Path $PSScriptRoot 'migration-runner.js'
$PreflightSql = Join-Path $RepoRoot 'BusFlow-Backend\prisma\scripts\preflight.sql'
$BackfillSql = Join-Path $RepoRoot 'BusFlow-Backend\prisma\scripts\backfill-reschedule-binding.sql'

# QA-039: Write DATABASE_URL to a restricted temporary env-file (NEVER passed in docker run CLI args)
$TempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("busflow-mig-env-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $TempDir -Force | Out-Null
$SecretEnvFile = Join-Path $TempDir 'db.env'

try {
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  $envLines = "DATABASE_URL=$DatabaseUrl`nDATABASE_READ_URL=$DatabaseUrl`n"
  [System.IO.File]::WriteAllText($SecretEnvFile, $envLines, $utf8NoBom)

  $dockerArgs = @('run', '--rm', '--env-file', $SecretEnvFile)
  if (-not [string]::IsNullOrWhiteSpace($DockerNetwork)) {
    $dockerArgs += @('--network', $DockerNetwork)
  }
  if (-not [string]::IsNullOrWhiteSpace($ExpectedDbName)) {
    $dockerArgs += @('-e', "EXPECTED_DB_NAME=$ExpectedDbName")
  }
  $dockerArgs += @('-e', "LOCK_KEY=$LockKey")
  if ($LockHoldSeconds -gt 0) {
    $dockerArgs += @('-e', "LOCK_HOLD_SECONDS=$LockHoldSeconds")
  }

  $dockerArgs += @(
    '-v', "${RunnerJs}:/scripts/migration-runner.js:ro",
    '-v', "${PreflightSql}:/scripts/preflight.sql:ro",
    '-v', "${BackfillSql}:/scripts/backfill-reschedule-binding.sql:ro",
    $MigrateImage,
    'node', '/scripts/migration-runner.js'
  )
  if ($RunMigrate) { $dockerArgs += '--run-migrate' }
  if ($RunBackfill) { $dockerArgs += '--run-backfill' }

  $prevPref = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & docker @dockerArgs
  $rc = $LASTEXITCODE
  $ErrorActionPreference = $prevPref

  if ($rc -ne 0) {
    throw "Migration runner failed with exit code $rc"
  }
} finally {
  if (Test-Path $TempDir) {
    Remove-Item -Recurse -Force $TempDir -ErrorAction SilentlyContinue
  }
}
