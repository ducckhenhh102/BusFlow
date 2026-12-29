-- QA-032: Durable refund crash recovery metadata & fencing version on hoan_tien
-- All columns are nullable or defaulted so legacy rows upgrade safely without data loss.

ALTER TABLE "hoan_tien"
  ADD COLUMN IF NOT EXISTS "processing_started_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "lease_expires_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "claim_version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "retry_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "last_inquiry_at" TIMESTAMPTZ;

-- Index to support fast operational lookup of stale in-flight refunds
CREATE INDEX IF NOT EXISTS "idx_hoan_tien_stale_recovery"
  ON "hoan_tien" ("trang_thai", "lease_expires_at", "thoi_gian_cap_nhat")
  WHERE "trang_thai" = 'CHO_HOAN';
