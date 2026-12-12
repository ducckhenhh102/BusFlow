-- Check for any pre-existing inconsistent ChiTietDatVe rows before applying composite FK
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM chi_tiet_dat_ve c
    JOIN dat_ve d ON d.ma_dat_ve = c.ma_dat_ve
    WHERE c.ma_chuyen <> d.ma_chuyen
  ) THEN
    RAISE EXCEPTION 'Inconsistent chi_tiet_dat_ve.ma_chuyen != dat_ve.ma_chuyen rows exist; aborting composite FK migration';
  END IF;
END $$;

-- Add composite unique key on parent dat_ve(ma_dat_ve, ma_chuyen)
CREATE UNIQUE INDEX "dat_ve_ma_dat_ve_ma_chuyen_key" ON "dat_ve"("ma_dat_ve", "ma_chuyen");

-- Replace single-column FK on chi_tiet_dat_ve(ma_dat_ve) with composite FK (ma_dat_ve, ma_chuyen)
ALTER TABLE "chi_tiet_dat_ve" DROP CONSTRAINT "chi_tiet_dat_ve_ma_dat_ve_fkey";

ALTER TABLE "chi_tiet_dat_ve"
  ADD CONSTRAINT "chi_tiet_dat_ve_ma_dat_ve_ma_chuyen_fkey"
  FOREIGN KEY ("ma_dat_ve", "ma_chuyen")
  REFERENCES "dat_ve"("ma_dat_ve", "ma_chuyen")
  ON DELETE RESTRICT ON UPDATE CASCADE;
