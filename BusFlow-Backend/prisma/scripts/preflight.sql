-- QA-030 Preflight checks BEFORE running `prisma migrate deploy`
-- Returns counts of anomalies that MUST be reviewed/resolved before applying constraints.

SELECT
  'NEGATIVE_LOYALTY_POINTS' AS check_name,
  COUNT(*)::int AS anomaly_count
FROM khach_hang
WHERE tong_diem < 0

UNION ALL

SELECT
  'LEGACY_PENDING_RESCHEDULE_UNLINKED' AS check_name,
  COUNT(*)::int AS anomaly_count
FROM yeu_cau_doi_huy
WHERE trang_thai = 'CHO_THANH_TOAN_BU'

UNION ALL

SELECT
  'DUPLICATE_ACTIVE_DOI_SOAT_REFUND' AS check_name,
  COUNT(*)::int AS anomaly_count
FROM (
  SELECT ma_thanh_toan
  FROM hoan_tien
  WHERE loai_hoan = 'DOI_SOAT_DEN_MUON'
    AND trang_thai IN ('CHO_HOAN', 'THANH_CONG')
  GROUP BY ma_thanh_toan
  HAVING COUNT(*) > 1
) d

UNION ALL

SELECT
  'DUPLICATE_ACTIVE_REQUEST_REFUND' AS check_name,
  COUNT(*)::int AS anomaly_count
FROM (
  SELECT ma_yeu_cau
  FROM hoan_tien
  WHERE ma_yeu_cau IS NOT NULL
    AND trang_thai IN ('CHO_HOAN', 'THANH_CONG')
  GROUP BY ma_yeu_cau
  HAVING COUNT(*) > 1
) r;
