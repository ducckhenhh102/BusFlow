$ErrorActionPreference = 'Stop'

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$ComposeFile = Join-Path $RepoRoot 'BusFlow-Infra\docker-compose.yml'
$ScratchDb = 'busflow_restore_check'
$TempDir = Join-Path $env:TEMP 'busflow-restore-drill'
New-Item -ItemType Directory -Force -Path $TempDir | Out-Null

$Sw = [System.Diagnostics.Stopwatch]::StartNew()

try {
  Write-Host "[1/5] Locating latest .dump artifact in MinIO busflow-backups..."
  $MountDir = ($TempDir -replace '\\', '/')
  $LatestObj = docker run --rm --network busflow_backend `
    --entrypoint /bin/sh `
    bitnamilegacy/minio-client:latest -c "set -e; mc alias set local http://minio:9000 minioadmin minioadmin >/dev/null; mc ls local/busflow-backups | awk '{print `$NF}' | grep '\.dump$' | sort | tail -n 1"
  if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($LatestObj)) {
    throw "No .dump backup found in MinIO busflow-backups"
  }
  $LatestObj = $LatestObj.Trim()
  Write-Host "Latest backup: $LatestObj"

  docker run --rm --network busflow_backend `
    -v "${MountDir}:/backups" `
    --entrypoint /bin/sh `
    bitnamilegacy/minio-client:latest -c "set -e; mc alias set local http://minio:9000 minioadmin minioadmin >/dev/null; mc cp local/busflow-backups/$LatestObj /backups/$LatestObj >/dev/null"
  if ($LASTEXITCODE -ne 0) { throw "Failed to download $LatestObj from MinIO" }

  Write-Host "[2/5] Preparing scratch database $ScratchDb with btree_gist..."
  docker compose -f $ComposeFile exec -T postgres psql -U busflow -d postgres -v ON_ERROR_STOP=1 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$ScratchDb' AND pid <> pg_backend_pid();" -c "DROP DATABASE IF EXISTS $ScratchDb;" -c "CREATE DATABASE $ScratchDb;" | Out-Null
  docker compose -f $ComposeFile exec -T postgres psql -U busflow -d $ScratchDb -v ON_ERROR_STOP=1 -c "CREATE EXTENSION IF NOT EXISTS btree_gist;" | Out-Null

  Write-Host "[3/5] Restoring $LatestObj into $ScratchDb..."
  $LocalDump = Join-Path $TempDir $LatestObj
  docker cp $LocalDump "busflow-postgres-1:/tmp/$LatestObj"
  if ($LASTEXITCODE -ne 0) { throw "docker cp to postgres failed" }
  docker compose -f $ComposeFile exec -T postgres pg_restore -U busflow -d $ScratchDb --no-owner --no-privileges "/tmp/$LatestObj"
  if ($LASTEXITCODE -ne 0) { throw "pg_restore failed with exit code $LASTEXITCODE" }
  docker compose -f $ComposeFile exec -T postgres rm -f "/tmp/$LatestObj" | Out-Null

  Write-Host "[4/5] Verifying 26 tables and row counts against primary DB..."
  $PrimaryTables = (docker compose -f $ComposeFile exec -T postgres psql -U busflow -d busflow -t -A -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_name <> '_prisma_migrations';").Trim()
  $RestoredTables = (docker compose -f $ComposeFile exec -T postgres psql -U busflow -d $ScratchDb -t -A -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_name <> '_prisma_migrations';").Trim()
  if ($PrimaryTables -ne $RestoredTables -or [int]$RestoredTables -lt 26) {
    throw "Table count mismatch: primary=$PrimaryTables restored=$RestoredTables"
  }

  $PrimaryUsers = (docker compose -f $ComposeFile exec -T postgres psql -U busflow -d busflow -t -A -c "SELECT count(*) FROM nguoi_dung;").Trim()
  $RestoredUsers = (docker compose -f $ComposeFile exec -T postgres psql -U busflow -d $ScratchDb -t -A -c "SELECT count(*) FROM nguoi_dung;").Trim()
  if ($PrimaryUsers -ne $RestoredUsers) {
    throw "Row count mismatch on nguoi_dung: primary=$PrimaryUsers restored=$RestoredUsers"
  }

  Write-Host "[5/5] Verifying GiST exclusion constraint raises SQLSTATE 23P01 on overlapping seat segment..."
  $GistSql = @'
DO $$
DECLARE
  v_trip uuid;
  v_tuyen uuid;
  v_xe uuid;
  v_seat uuid;
  v_kh uuid;
  v_dv1 uuid := gen_random_uuid();
  v_dv2 uuid := gen_random_uuid();
  v_t1 uuid;
  v_t2 uuid;
  v_t3 uuid;
BEGIN
  SELECT ma_chuyen, ma_tuyen, ma_xe INTO v_trip, v_tuyen, v_xe FROM chuyen_xe LIMIT 1;
  SELECT g.ma_ghe INTO v_seat
    FROM ghe g
   WHERE g.ma_xe = v_xe
     AND NOT EXISTS (
       SELECT 1 FROM chi_tiet_dat_ve c
        WHERE c.ma_chuyen = v_trip AND c.ma_ghe = g.ma_ghe
     )
   LIMIT 1;
  IF v_seat IS NULL THEN
    SELECT ma_ghe INTO v_seat FROM ghe WHERE ma_xe = v_xe LIMIT 1;
    DELETE FROM chi_tiet_dat_ve WHERE ma_chuyen = v_trip AND ma_ghe = v_seat;
  END IF;
  SELECT ma_khach_hang INTO v_kh FROM khach_hang LIMIT 1;
  SELECT ma_tram INTO v_t1 FROM tuyen_tram WHERE ma_tuyen = v_tuyen ORDER BY thu_tu_dung ASC OFFSET 0 LIMIT 1;
  SELECT ma_tram INTO v_t2 FROM tuyen_tram WHERE ma_tuyen = v_tuyen ORDER BY thu_tu_dung ASC OFFSET 1 LIMIT 1;
  SELECT ma_tram INTO v_t3 FROM tuyen_tram WHERE ma_tuyen = v_tuyen ORDER BY thu_tu_dung ASC OFFSET 2 LIMIT 1;
  IF v_t3 IS NULL THEN v_t3 := v_t2; END IF;

  INSERT INTO dat_ve (ma_dat_ve, ma_khach_hang, ma_chuyen, kenh_ban, tong_tien, trang_thai, thoi_han_thanh_toan)
  VALUES (v_dv1, v_kh, v_trip, 'TRUC_TUYEN', 150000, 'DA_THANH_TOAN', now() + interval '1 hour');

  INSERT INTO dat_ve (ma_dat_ve, ma_khach_hang, ma_chuyen, kenh_ban, tong_tien, trang_thai, thoi_han_thanh_toan)
  VALUES (v_dv2, v_kh, v_trip, 'TRUC_TUYEN', 150000, 'DA_THANH_TOAN', now() + interval '1 hour');

  INSERT INTO chi_tiet_dat_ve (ma_chi_tiet, ma_dat_ve, ma_chuyen, ma_ghe, ma_tram_len, ma_tram_xuong, thu_tu_len, thu_tu_xuong, gia_ve, trang_thai)
  VALUES (gen_random_uuid(), v_dv1, v_trip, v_seat, v_t1, v_t3, 1, 3, 150000, 'DA_THANH_TOAN');

  BEGIN
    INSERT INTO chi_tiet_dat_ve (ma_chi_tiet, ma_dat_ve, ma_chuyen, ma_ghe, ma_tram_len, ma_tram_xuong, thu_tu_len, thu_tu_xuong, gia_ve, trang_thai)
    VALUES (gen_random_uuid(), v_dv2, v_trip, v_seat, v_t1, v_t2, 1, 2, 100000, 'DA_THANH_TOAN');
    RAISE EXCEPTION 'GIST_CHECK_FAILED_NO_23P01';
  EXCEPTION WHEN exclusion_violation THEN
    RAISE NOTICE 'GIST_23P01_CONFIRMED';
  END;
END $$;
'@
  $PrevEap = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $GistOut = $GistSql | docker compose -f $ComposeFile exec -T postgres psql -U busflow -d $ScratchDb -v ON_ERROR_STOP=1 2>&1
  $GistExit = $LASTEXITCODE
  $ErrorActionPreference = $PrevEap
  if ($GistExit -ne 0 -or ($GistOut -join "`n") -notmatch 'GIST_23P01_CONFIRMED') {
    throw "GiST exclusion constraint verification failed: $($GistOut -join "`n")"
  }

  $Sw.Stop()
  $RtoSec = [math]::Round($Sw.Elapsed.TotalSeconds, 2)
  Write-Output "RESTORED_OBJECT=$LatestObj"
  Write-Output "RESTORED_TABLES=$RestoredTables"
  Write-Output "RESTORED_USERS=$RestoredUsers"
  Write-Output "GIST_VERIFIED=true"
  Write-Output "RTO_SECONDS=$RtoSec"
}
finally {
  docker compose -f $ComposeFile exec -T postgres psql -U busflow -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$ScratchDb' AND pid <> pg_backend_pid();" -c "DROP DATABASE IF EXISTS $ScratchDb;" | Out-Null
  Remove-Item -Recurse -Force $TempDir -ErrorAction SilentlyContinue
}
