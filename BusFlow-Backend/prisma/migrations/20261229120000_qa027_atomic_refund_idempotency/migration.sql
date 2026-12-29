-- QA-027: Atomic refund claim, stable idempotency key, and partial uniqueness
ALTER TABLE "hoan_tien"
  ADD COLUMN "ma_yeu_cau_hoan" VARCHAR(128);

CREATE UNIQUE INDEX "hoan_tien_ma_yeu_cau_hoan_key"
  ON "hoan_tien"("ma_yeu_cau_hoan");

-- At most one active/completed DOI_SOAT refund per payment transaction (preserves partial HUY_VE/DOI_CHUYEN refunds)
CREATE UNIQUE INDEX "uq_hoan_tien_doi_soat_active_per_payment"
  ON "hoan_tien"("ma_thanh_toan")
  WHERE "loai_hoan" = 'DOI_SOAT_DEN_MUON' AND "trang_thai" IN ('CHO_HOAN', 'THANH_CONG');

-- At most one active/completed refund per after-sales request
CREATE UNIQUE INDEX "uq_hoan_tien_active_per_request"
  ON "hoan_tien"("ma_yeu_cau")
  WHERE "ma_yeu_cau" IS NOT NULL AND "trang_thai" IN ('CHO_HOAN', 'THANH_CONG');
