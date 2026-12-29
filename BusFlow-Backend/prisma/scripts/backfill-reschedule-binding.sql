-- QA-030 Safe Idempotent Backfill for legacy CHO_THANH_TOAN_BU reschedule requests
-- ONLY links a reschedule request when there is EXACTLY ONE unambiguous matching top-up DatVe:
--   - Same customer (owner of original ticket)
--   - Same target trip (ma_chuyen_moi), target seat (ma_ghe_moi), boarding/alighting stops
--   - Exact top-up amount (dat_ve.tong_tien = yeu_cau_doi_huy.chenh_lech_gia)
--   - Single-seat TRUC_TUYEN booking currently CHO_THANH_TOAN
--   - Created within +/- 10 seconds of the reschedule request
--   - Not already bound to any other YeuCauDoiHuy
-- Ambiguous (0 or >1 candidates) rows remain NULL for manual CSKH/Accounting reconciliation.

WITH candidates AS (
  SELECT
    yc.ma_yeu_cau,
    dv.ma_dat_ve,
    COUNT(*) OVER (PARTITION BY yc.ma_yeu_cau) AS candidate_count_for_yc,
    COUNT(*) OVER (PARTITION BY dv.ma_dat_ve) AS candidate_count_for_dv
  FROM yeu_cau_doi_huy yc
  JOIN ve_xe v ON v.ma_ve = yc.ma_ve
  JOIN chi_tiet_dat_ve old_ct ON old_ct.ma_chi_tiet = v.ma_chi_tiet
  JOIN dat_ve old_dv ON old_dv.ma_dat_ve = old_ct.ma_dat_ve
  JOIN dat_ve dv
    ON dv.ma_khach_hang = old_dv.ma_khach_hang
   AND dv.ma_chuyen = yc.ma_chuyen_moi
   AND dv.kenh_ban = 'TRUC_TUYEN'
   AND dv.trang_thai = 'CHO_THANH_TOAN'
   AND dv.tong_tien = yc.chenh_lech_gia
   AND dv.thoi_gian_dat BETWEEN (yc.thoi_gian - INTERVAL '10 seconds') AND (yc.thoi_gian + INTERVAL '10 seconds')
  JOIN chi_tiet_dat_ve new_ct
    ON new_ct.ma_dat_ve = dv.ma_dat_ve
   AND new_ct.ma_ghe = yc.ma_ghe_moi
   AND new_ct.ma_tram_len = yc.ma_tram_len_moi
   AND new_ct.ma_tram_xuong = yc.ma_tram_xuong_moi
  WHERE yc.trang_thai = 'CHO_THANH_TOAN_BU'
    AND yc.ma_dat_ve_bu IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM yeu_cau_doi_huy other WHERE other.ma_dat_ve_bu = dv.ma_dat_ve
    )
    AND (SELECT COUNT(*) FROM chi_tiet_dat_ve c2 WHERE c2.ma_dat_ve = dv.ma_dat_ve) = 1
),
unambiguous AS (
  SELECT ma_yeu_cau, ma_dat_ve
  FROM candidates
  WHERE candidate_count_for_yc = 1
    AND candidate_count_for_dv = 1
)
UPDATE yeu_cau_doi_huy yc
SET ma_dat_ve_bu = u.ma_dat_ve
FROM unambiguous u
WHERE yc.ma_yeu_cau = u.ma_yeu_cau
  AND yc.ma_dat_ve_bu IS NULL;

-- Report remaining unlinked CHO_THANH_TOAN_BU rows requiring manual review
SELECT
  ma_yeu_cau,
  ma_ve,
  ma_chuyen_moi,
  ma_ghe_moi,
  chenh_lech_gia,
  thoi_gian
FROM yeu_cau_doi_huy
WHERE trang_thai = 'CHO_THANH_TOAN_BU'
  AND ma_dat_ve_bu IS NULL
ORDER BY thoi_gian DESC;
