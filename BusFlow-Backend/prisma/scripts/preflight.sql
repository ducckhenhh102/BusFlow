-- QA-030 / QA-033 Production-safe read-only preflight checks BEFORE running `prisma migrate deploy`
-- Single-statement SELECT compatible with psql AND Prisma $queryRawUnsafe.
-- Works cleanly on BOTH fresh databases (no business tables yet) and legacy/existing databases.

SELECT check_name, anomaly_count
FROM (
  SELECT
    'FRESH_INSTALL' AS check_name,
    CASE WHEN to_regclass('public.khach_hang') IS NULL THEN 1 ELSE 0 END AS anomaly_count

  UNION ALL

  SELECT
    'NEGATIVE_LOYALTY_POINTS' AS check_name,
    CASE
      WHEN to_regclass('public.khach_hang') IS NULL THEN 0
      ELSE (
        xpath(
          '/row/cnt/text()',
          query_to_xml('SELECT COUNT(*)::int AS cnt FROM khach_hang WHERE tong_diem < 0', false, true, '')
        )
      )[1]::text::int
    END AS anomaly_count

  UNION ALL

  SELECT
    'LEGACY_PENDING_RESCHEDULE_UNLINKED' AS check_name,
    CASE
      WHEN to_regclass('public.yeu_cau_doi_huy') IS NULL THEN 0
      WHEN EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'yeu_cau_doi_huy'
          AND column_name = 'ma_dat_ve_bu'
      ) THEN (
        xpath(
          '/row/cnt/text()',
          query_to_xml(
            'SELECT COUNT(*)::int AS cnt FROM yeu_cau_doi_huy WHERE trang_thai = ''CHO_THANH_TOAN_BU'' AND ma_dat_ve_bu IS NULL',
            false, true, ''
          )
        )
      )[1]::text::int
      ELSE (
        xpath(
          '/row/cnt/text()',
          query_to_xml(
            'SELECT COUNT(*)::int AS cnt FROM yeu_cau_doi_huy WHERE trang_thai = ''CHO_THANH_TOAN_BU''',
            false, true, ''
          )
        )
      )[1]::text::int
    END AS anomaly_count

  UNION ALL

  SELECT
    'DUPLICATE_ACTIVE_DOI_SOAT_REFUND' AS check_name,
    CASE
      WHEN to_regclass('public.hoan_tien') IS NULL THEN 0
      ELSE (
        xpath(
          '/row/cnt/text()',
          query_to_xml(
            'SELECT COUNT(*)::int AS cnt FROM (SELECT ma_thanh_toan FROM hoan_tien WHERE loai_hoan = ''DOI_SOAT_DEN_MUON'' AND trang_thai IN (''CHO_HOAN'', ''THANH_CONG'') GROUP BY ma_thanh_toan HAVING COUNT(*) > 1) d',
            false, true, ''
          )
        )
      )[1]::text::int
    END AS anomaly_count

  UNION ALL

  SELECT
    'DUPLICATE_ACTIVE_REQUEST_REFUND' AS check_name,
    CASE
      WHEN to_regclass('public.hoan_tien') IS NULL THEN 0
      ELSE (
        xpath(
          '/row/cnt/text()',
          query_to_xml(
            'SELECT COUNT(*)::int AS cnt FROM (SELECT ma_yeu_cau FROM hoan_tien WHERE ma_yeu_cau IS NOT NULL AND trang_thai IN (''CHO_HOAN'', ''THANH_CONG'') GROUP BY ma_yeu_cau HAVING COUNT(*) > 1) r',
            false, true, ''
          )
        )
      )[1]::text::int
    END AS anomaly_count

  UNION ALL

  SELECT
    'STALE_IN_FLIGHT_REFUNDS' AS check_name,
    CASE
      WHEN to_regclass('public.hoan_tien') IS NULL THEN 0
      ELSE (
        xpath(
          '/row/cnt/text()',
          query_to_xml(
            'SELECT COUNT(*)::int AS cnt FROM hoan_tien WHERE trang_thai = ''CHO_HOAN'' AND thoi_gian_cap_nhat < NOW() - INTERVAL ''5 minutes''',
            false, true, ''
          )
        )
      )[1]::text::int
    END AS anomaly_count
) checks
ORDER BY check_name;
