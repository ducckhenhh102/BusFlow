param(
  [string]$SearchDuration = '60s',
  [string]$WebhookSecret = 'busflow-sandbox-webhook-secret-2026'
)

$ErrorActionPreference = 'Stop'

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$ComposeFile = Join-Path $RepoRoot 'BusFlow-Infra\docker-compose.yml'
$LoadDir = (Join-Path $RepoRoot 'BusFlow-Infra\tests\load') -replace '\\', '/'
$RunId = "k6-$(Get-Date -Format 'yyyyMMddHHmmss')"
$LoadDb = 'busflow_qa_load'
$ApiContainer = "busflow-api-load-$RunId"

try {
  Write-Host "[1/5] Preparing isolated disposable database $LoadDb..."
  docker compose -f $ComposeFile exec -T postgres psql -U busflow -d postgres -v ON_ERROR_STOP=1 `
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$LoadDb' AND pid <> pg_backend_pid();" `
    -c "DROP DATABASE IF EXISTS $LoadDb;" `
    -c "CREATE DATABASE $LoadDb;" | Out-Null
  docker compose -f $ComposeFile exec -T postgres psql -U busflow -d $LoadDb -v ON_ERROR_STOP=1 `
    -c "CREATE EXTENSION IF NOT EXISTS btree_gist;" | Out-Null

  Write-Host "[2/5] Migrating, seeding, and starting isolated production API container..."
  docker run --rm --network busflow_backend `
    -e "DATABASE_URL=postgresql://busflow:busflow@postgres:5432/$LoadDb" `
    -e "DATABASE_READ_URL=postgresql://busflow:busflow@postgres:5432/$LoadDb" `
    -e "REDIS_URL=redis://redis:6379" `
    -e "RABBITMQ_URL=amqp://busflow:busflow@rabbitmq:5672" `
    -e "RABBITMQ_QUEUE_PREFIX=load." `
    -e "MINIO_ENDPOINT=minio" `
    -e "MINIO_PORT=9000" `
    -e "MINIO_USE_SSL=false" `
    -e "MINIO_ACCESS_KEY=minioadmin" `
    -e "MINIO_SECRET_KEY=minioadmin" `
    -e "MINIO_BUCKET=busflow" `
    -e "JWT_SECRET=busflow-qa-jwt-secret-key-2026" `
    -e "JWT_REFRESH_SECRET=busflow-qa-refresh-secret-key-2026" `
    -e "QR_HMAC_SECRET=busflow-qa-qr-hmac-secret-2026" `
    -e "PAYMENT_WEBHOOK_SECRET=$WebhookSecret" `
    busflow-api:latest sh -c "npx prisma migrate deploy && npm run seed" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Failed to migrate/seed $LoadDb" }

  docker run -d --rm --name $ApiContainer --network busflow_backend `
    -e "NODE_ENV=production" `
    -e "DATABASE_URL=postgresql://busflow:busflow@postgres:5432/$LoadDb" `
    -e "DATABASE_READ_URL=postgresql://busflow:busflow@postgres:5432/$LoadDb" `
    -e "REDIS_URL=redis://redis:6379" `
    -e "RABBITMQ_URL=amqp://busflow:busflow@rabbitmq:5672" `
    -e "RABBITMQ_QUEUE_PREFIX=load." `
    -e "MINIO_ENDPOINT=minio" `
    -e "MINIO_PORT=9000" `
    -e "MINIO_USE_SSL=false" `
    -e "MINIO_ACCESS_KEY=minioadmin" `
    -e "MINIO_SECRET_KEY=minioadmin" `
    -e "MINIO_BUCKET=busflow" `
    -e "JWT_SECRET=busflow-qa-jwt-secret-key-2026" `
    -e "JWT_REFRESH_SECRET=busflow-qa-refresh-secret-key-2026" `
    -e "QR_HMAC_SECRET=busflow-qa-qr-hmac-secret-2026" `
    -e "PAYMENT_WEBHOOK_SECRET=$WebhookSecret" `
    busflow-api-prod:latest | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Failed to start isolated production API container" }

  $ready = $false
  $PrevEap = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  for ($i = 0; $i -lt 30; $i++) {
    docker run --rm --network busflow_backend curlimages/curl:8.11.0 -fsS "http://${ApiContainer}:4000/health" > $null 2>&1
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Seconds 1
  }
  $ErrorActionPreference = $PrevEap
  if (-not $ready) { throw "Isolated production API did not become healthy in time" }

  Write-Host "[3/5] Running k6 search-p95.js (100 VUs, $SearchDuration)..."
  docker run --rm --network busflow_backend `
    -v "${LoadDir}:/scripts:ro" `
    -e "BASE_URL=http://${ApiContainer}:4000" `
    -e "K6_DURATION=$SearchDuration" `
    grafana/k6 run /scripts/search-p95.js
  if ($LASTEXITCODE -ne 0) { throw "k6 search-p95.js failed" }

  Write-Host "[4/5] Running k6 booking-contention.js (100 distinct VUs racing 1 seat + payment + adjacent segment)..."
  docker run --rm --network busflow_backend `
    -v "${LoadDir}:/scripts:ro" `
    -e "BASE_URL=http://${ApiContainer}:4000" `
    -e "PAYMENT_WEBHOOK_SECRET=$WebhookSecret" `
    -e "LOAD_RUN_ID=$RunId" `
    grafana/k6 run /scripts/booking-contention.js
  if ($LASTEXITCODE -ne 0) { throw "k6 booking-contention.js failed" }

  Write-Host "[5/5] Verifying PostgreSQL invariants on $LoadDb for run $RunId..."
  $Sql = @"
SELECT
  (SELECT COUNT(*) FROM chi_tiet_dat_ve a
     JOIN chi_tiet_dat_ve b
       ON a.ma_chuyen=b.ma_chuyen AND a.ma_ghe=b.ma_ghe AND a.ma_chi_tiet<b.ma_chi_tiet
      AND a.trang_thai IN ('CHO_THANH_TOAN','DA_THANH_TOAN','DA_LEN_XE')
      AND b.trang_thai IN ('CHO_THANH_TOAN','DA_THANH_TOAN','DA_LEN_XE')
      AND int4range(a.thu_tu_len,a.thu_tu_xuong,'[)') && int4range(b.thu_tu_len,b.thu_tu_xuong,'[)')) AS overlapping_segments,
  (SELECT COUNT(*) FROM thanh_toan WHERE ma_giao_dich LIKE '${RunId}-WIN-%' AND trang_thai='THANH_CONG') AS confirmed_payments,
  (SELECT COUNT(*) FROM dat_ve WHERE ma_dat_ve IN (SELECT ma_dat_ve FROM thanh_toan WHERE ma_giao_dich LIKE '${RunId}-WIN-%') AND trang_thai='DA_THANH_TOAN') AS confirmed_orders,
  (SELECT COUNT(*) FROM ve_xe WHERE ma_chi_tiet IN (SELECT ma_chi_tiet FROM chi_tiet_dat_ve WHERE ma_dat_ve IN (SELECT ma_dat_ve FROM thanh_toan WHERE ma_giao_dich LIKE '${RunId}-WIN-%')) AND trang_thai='HIEU_LUC') AS valid_tickets,
  (SELECT COUNT(*) FROM hoa_don WHERE ma_dat_ve IN (SELECT ma_dat_ve FROM thanh_toan WHERE ma_giao_dich LIKE '${RunId}-WIN-%')) AS invoices,
  (SELECT COUNT(*) FROM (SELECT ma_su_kien FROM lich_su_diem_thuong GROUP BY ma_su_kien HAVING COUNT(*) > 1) dup) AS duplicate_loyalty_events;
"@
  $Out = (docker compose -f $ComposeFile exec -T postgres psql -U busflow -d $LoadDb -t -A -F ',' -c $Sql).Trim()
  Write-Output "SQL_INVARIANTS=$Out"
  if ($Out -ne '0,1,1,1,1,0') {
    throw "PostgreSQL invariants mismatch! Expected '0,1,1,1,1,0', got '$Out'"
  }
  Write-Output "LOAD_VERIFICATION=PASS"
}
finally {
  docker rm -f $ApiContainer > $null 2>&1
  docker compose -f $ComposeFile exec -T postgres psql -U busflow -d postgres `
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$LoadDb' AND pid <> pg_backend_pid();" `
    -c "DROP DATABASE IF EXISTS $LoadDb;" | Out-Null
}
