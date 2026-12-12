$ErrorActionPreference = 'Stop'

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$ComposeFile = Join-Path $RepoRoot 'BusFlow-Infra\docker-compose.yml'
$Timestamp = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$BackupFile = "busflow-$Timestamp.dump"
$TempDir = Join-Path $env:TEMP 'busflow-backups'
New-Item -ItemType Directory -Force -Path $TempDir | Out-Null
$LocalDump = Join-Path $TempDir $BackupFile

$Sw = [System.Diagnostics.Stopwatch]::StartNew()

Write-Host "[1/3] Creating PostgreSQL custom-format dump ($BackupFile)..."
docker compose -f $ComposeFile exec -T postgres pg_dump -U busflow -d busflow -Fc -f "/tmp/$BackupFile"
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed with exit code $LASTEXITCODE" }

docker cp "busflow-postgres-1:/tmp/$BackupFile" $LocalDump
if ($LASTEXITCODE -ne 0) { throw "docker cp from postgres failed" }
docker compose -f $ComposeFile exec -T postgres rm -f "/tmp/$BackupFile" | Out-Null

Write-Host "[2/3] Uploading $BackupFile to MinIO bucket busflow-backups..."
$MountDir = ($TempDir -replace '\\', '/')
docker run --rm --network busflow_backend `
  -v "${MountDir}:/backups:ro" `
  --entrypoint /bin/sh `
  bitnamilegacy/minio-client:latest -c "set -e; mc alias set local http://minio:9000 minioadmin minioadmin; mc mb --ignore-existing local/busflow-backups; mc cp /backups/$BackupFile local/busflow-backups/$BackupFile; mc stat local/busflow-backups/$BackupFile"
if ($LASTEXITCODE -ne 0) { throw "MinIO upload failed with exit code $LASTEXITCODE" }

$SizeBytes = (Get-Item $LocalDump).Length
Remove-Item -Force $LocalDump -ErrorAction SilentlyContinue
$Sw.Stop()

Write-Host "[3/3] Backup completed successfully."
Write-Output "BACKUP_OBJECT=$BackupFile"
Write-Output "BACKUP_SIZE_BYTES=$SizeBytes"
Write-Output "BACKUP_ELAPSED_SECONDS=$([math]::Round($Sw.Elapsed.TotalSeconds, 2))"
