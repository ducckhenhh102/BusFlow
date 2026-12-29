param(
  [string]$DatabaseUrl = $env:DATABASE_URL,
  [string]$ExpectedDbName = $env:EXPECTED_DB_NAME,
  [string]$DockerNetwork = $env:DOCKER_NETWORK,
  [string]$MigrateImage = $env:MIGRATE_IMAGE,
  [string]$PsqlImage = $(if ($env:PSQL_IMAGE) { $env:PSQL_IMAGE } else { 'postgres:16-alpine' }),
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
$PreflightSql = Get-Content (Join-Path $RepoRoot 'BusFlow-Backend\prisma\scripts\preflight.sql') -Raw
$BackfillSql = Get-Content (Join-Path $RepoRoot 'BusFlow-Backend\prisma\scripts\backfill-reschedule-binding.sql') -Raw

$NetArgs = @()
if (-not [string]::IsNullOrWhiteSpace($DockerNetwork)) {
  $NetArgs = @('--network', $DockerNetwork)
}

function Invoke-Psql {
  param(
    [string[]]$PsqlArgs,
    [string]$StdinText = $null
  )
  $prevPref = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $dockerArgs = @('run', '--rm', '-i') + $NetArgs + @('-e', "DATABASE_URL=$DatabaseUrl", $PsqlImage, 'psql', $DatabaseUrl, '-v', 'ON_ERROR_STOP=1') + $PsqlArgs
    if ($null -ne $StdinText) {
      $out = $StdinText | & docker @dockerArgs 2>&1
    } else {
      $out = & docker @dockerArgs 2>&1
    }
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $prevPref
  }
  if ($code -ne 0) {
    throw "PostgreSQL command failed (exit $code). Check target connectivity, credentials, and SSL configuration."
  }
  return $out
}

# 1) Verify connectivity and target DB identity without leaking credentials
$ConnectedDbRaw = Invoke-Psql -PsqlArgs @('-t', '-A', '-c', 'SELECT current_database();')
$ConnectedDb = ($ConnectedDbRaw | Where-Object { $_ -and ($_ -notmatch '^NOTICE:') } | Select-Object -Last 1).ToString().Trim()
if ([string]::IsNullOrWhiteSpace($ConnectedDb)) {
  throw "Failed to identify connected PostgreSQL database."
}
Write-Host "[Target] Connected to PostgreSQL database='$ConnectedDb'"

if (-not [string]::IsNullOrWhiteSpace($ExpectedDbName) -and $ConnectedDb -ne $ExpectedDbName) {
  throw "Target database mismatch: connected='$ConnectedDb', expected='$ExpectedDbName'."
}

# 2) Acquire PostgreSQL session advisory lock to prevent concurrent migration runners
$LockContainer = "busflow-mig-lock-$PID-$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())"
try {
  $lockSql = "DO `$`$ BEGIN IF NOT pg_try_advisory_lock($LockKey) THEN RAISE EXCEPTION 'MIGRATION_LOCK_BUSY'; END IF; PERFORM pg_sleep(600); END `$`$;"
  $lockArgs = @('run', '-d', '--name', $LockContainer) + $NetArgs + @('-e', "DATABASE_URL=$DatabaseUrl", $PsqlImage, 'psql', $DatabaseUrl, '-v', 'ON_ERROR_STOP=1', '-t', '-A', '-c', $lockSql)
  $prevPref = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $null = & docker @lockArgs 2>&1
  $startRc = $LASTEXITCODE
  $ErrorActionPreference = $prevPref
  if ($startRc -ne 0) {
    throw "Failed to start advisory lock container."
  }

  Start-Sleep -Milliseconds 1200
  $prevPref = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $isRunning = (& docker inspect -f '{{.State.Running}}' $LockContainer 2>$null)
  $ErrorActionPreference = $prevPref
  if ($isRunning -ne 'true') {
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $lockLogs = (& docker logs $LockContainer 2>&1) -join "`n"
    $ErrorActionPreference = $prevPref
    if ($lockLogs -match 'MIGRATION_LOCK_BUSY') {
      throw "MIGRATION_LOCK_BUSY: Another migration runner currently holds advisory lock $LockKey."
    }
    throw "Failed to acquire PostgreSQL migration advisory lock $LockKey."
  }
  Write-Host "[Lock] Acquired PostgreSQL advisory lock $LockKey"

  if ($LockHoldSeconds -gt 0) {
    Start-Sleep -Seconds $LockHoldSeconds
  }

  # 3) Run Preflight SQL
  Write-Host "[Preflight] Inspecting database '$ConnectedDb' for migration blockers..."
  $PreflightOut = Invoke-Psql -PsqlArgs @('-t', '-A', '-F', '=') -StdinText $PreflightSql

  $Blockers = @()
  $IsFresh = $false
  foreach ($line in $PreflightOut) {
    $s = $line.ToString().Trim()
    if ([string]::IsNullOrWhiteSpace($s)) { continue }
    if ($s -match '^(NOTICE|CREATE TABLE|TRUNCATE TABLE|DO)$') { continue }
    if ($s -notmatch '^[A-Z0-9_]+=[0-9]+$') { continue }
    Write-Output "PREFLIGHT:$s"
    $parts = $s.Split('=')
    $name = $parts[0].Trim()
    $cnt = [int]$parts[1].Trim()
    if ($name -eq 'FRESH_INSTALL' -and $cnt -eq 1) {
      $IsFresh = $true
    }
    if ($name -in @('NEGATIVE_LOYALTY_POINTS', 'DUPLICATE_ACTIVE_DOI_SOAT_REFUND', 'DUPLICATE_ACTIVE_REQUEST_REFUND') -and $cnt -gt 0) {
      $Blockers += "$name=$cnt"
    }
  }

  if ($Blockers.Count -gt 0) {
    throw "PREFLIGHT_BLOCKED: Resolve data anomalies before running prisma migrate deploy: $($Blockers -join ', ')"
  }

  if ($IsFresh) {
    Write-Host "[Preflight] Fresh database detected (no existing business tables). Proceeding safely."
  }

  # 4) Run Prisma migrate deploy using explicit release image
  if ($RunMigrate) {
    if ([string]::IsNullOrWhiteSpace($MigrateImage)) {
      throw "MigrateImage is required when -RunMigrate is specified (e.g. busflow-api-prod:latest or ghcr.io/<owner>/busflow-backend:<sha>)."
    }
    Write-Host "[Migrate] Running prisma migrate deploy using image '$MigrateImage' against '$ConnectedDb'..."
    $migArgs = @('run', '--rm') + $NetArgs + @(
      '-e', "DATABASE_URL=$DatabaseUrl",
      '-e', "DATABASE_READ_URL=$DatabaseUrl",
      '-e', 'NPM_CONFIG_UPDATE_NOTIFIER=false',
      $MigrateImage, 'npx', 'prisma', 'migrate', 'deploy'
    )
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    & docker @migArgs
    $migRc = $LASTEXITCODE
    $ErrorActionPreference = $prevPref
    if ($migRc -ne 0) {
      throw "prisma migrate deploy failed with exit code $migRc"
    }
  }

  # 5) Run safe idempotent backfill
  if ($RunBackfill) {
    Write-Host "[Backfill] Running safe idempotent reschedule binding backfill on '$ConnectedDb'..."
    $BackfillOut = Invoke-Psql -PsqlArgs @('-t', '-A') -StdinText $BackfillSql
    foreach ($line in $BackfillOut) {
      $s = $line.ToString().Trim()
      if ([string]::IsNullOrWhiteSpace($s)) { continue }
      if ($s -match '^(NOTICE|UPDATE )') { continue }
      Write-Output "BACKFILL:$s"
    }
  }

  Write-Output "MIGRATION_WORKFLOW=PASS"
} finally {
  $prevPref = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $null = & docker stop -t 2 $LockContainer 2>$null
  $null = & docker rm -f $LockContainer 2>$null
  $ErrorActionPreference = $prevPref
}
