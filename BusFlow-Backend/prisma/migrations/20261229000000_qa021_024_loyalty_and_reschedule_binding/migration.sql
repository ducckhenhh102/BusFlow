-- QA-021: Prevent negative loyalty balance at the database level
ALTER TABLE "khach_hang"
  ADD CONSTRAINT "chk_khach_hang_tong_diem_non_negative" CHECK ("tong_diem" >= 0);

-- QA-024: Explicitly bind a positive-diff reschedule request to its unique top-up DatVe
ALTER TABLE "yeu_cau_doi_huy"
  ADD COLUMN "ma_dat_ve_bu" UUID;

CREATE UNIQUE INDEX "yeu_cau_doi_huy_ma_dat_ve_bu_key"
  ON "yeu_cau_doi_huy"("ma_dat_ve_bu");

ALTER TABLE "yeu_cau_doi_huy"
  ADD CONSTRAINT "yeu_cau_doi_huy_ma_dat_ve_bu_fkey"
  FOREIGN KEY ("ma_dat_ve_bu") REFERENCES "dat_ve"("ma_dat_ve")
  ON DELETE SET NULL ON UPDATE CASCADE;
