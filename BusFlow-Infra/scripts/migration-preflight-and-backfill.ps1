param(
  [Parameter(Mandatory = $true)]
  [string]$DatabaseName,
  [switch]$RunMigrate,
  [switch]$RunBackfill
)

$ErrorActionPreference = 'Stop'

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$ComposeFile = Join-Path $RepoRoot 'BusFlow-Infra\docker-compose.yml'
$PreflightSql = Get-Content (Join-Path $RepoRoot 'BusFlow-Backend\prisma\scripts\preflight.sql') -Raw
$BackfillSql = Get-Content (Join-Path $RepoRoot 'BusFlow-Backend\prisma\scripts\backfill-reschedule-binding.sql') -Raw

Write-Host "[Preflight] Inspecting database '$DatabaseName' for migration blockers..."
$PreflightOut = $PreflightSql | docker compose -f $ComposeFile exec -T postgres psql -U busflow -d $DatabaseName -t -A -F '=' -v ON_ERROR_STOP=1
if ($LASTEXITCODE -ne 0) { throw "Preflight SQL failed" }

$Blockers = @()
foreach ($line in $PreflightOut) {
  if ([string]::IsNullOrWhiteSpace($line)) { continue }
  Write-Output "PREFLIGHT:$line"
  $parts = $line.Split('=')
  if ($parts.Length -eq 2) {
    $name = $parts[0].Trim()
    $cnt = [int]$parts[1].Trim()
    if ($name -in @('NEGATIVE_LOYALTY_POINTS', 'DUPLICATE_ACTIVE_DOI_SOAT_REFUND', 'DUPLICATE_ACTIVE_REQUEST_REFUND') -and $cnt -gt 0) {
      $Blockers += "$name=$cnt"
    }
  }
}

if ($Blockers.Count -gt 0) {
  throw "PREFLIGHT_BLOCKED: Resolve data anomalies before running prisma migrate deploy: $($Blockers -join ', ')"
}

if ($RunMigrate) {
  Write-Host "[Migrate] Running prisma migrate deploy against '$DatabaseName'..."
  docker compose -f $ComposeFile run --rm --no-deps -T `
    -e "DATABASE_URL=postgresql://busflow:busflow@postgres:5432/$DatabaseName" `
    -e "DATABASE_READ_URL=postgresql://busflow:busflow@postgres:5432/$DatabaseName" `
    api npx prisma migrate deploy
  if ($LASTEXITCODE -ne 0) { throw "prisma migrate deploy failed" }
}

if ($RunBackfill) {
  Write-Host "[Backfill] Running safe idempotent reschedule binding backfill on '$DatabaseName'..."
  $BackfillOut = $BackfillSql | docker compose -f $ComposeFile exec -T postgres psql -U busflow -d $DatabaseName -t -A -v ON_ERROR_STOP=1
  if ($LASTEXITCODE -ne 0) { throw "Backfill SQL failed" }
  foreach ($line in $BackfillOut) {
    if (-not [string]::IsNullOrWhiteSpace($line)) {
      Write-Output "BACKFILL:$line"
    }
  }
}

Write-Output "MIGRATION_WORKFLOW=PASS"
