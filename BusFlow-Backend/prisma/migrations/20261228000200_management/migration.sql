-- CreateTable
CREATE TABLE "phong_ban" (
    "ten" VARCHAR(64) NOT NULL,

    CONSTRAINT "phong_ban_pkey" PRIMARY KEY ("ten")
);

-- CreateTable
CREATE TABLE "vai_tro" (
    "ma" TEXT NOT NULL,

    CONSTRAINT "vai_tro_pkey" PRIMARY KEY ("ma")
);

-- CreateTable
CREATE TABLE "quyen" (
    "ma" TEXT NOT NULL,

    CONSTRAINT "quyen_pkey" PRIMARY KEY ("ma")
);

-- CreateTable
CREATE TABLE "vai_tro_quyen" (
    "vaiTro" TEXT NOT NULL,
    "quyen" TEXT NOT NULL,

    CONSTRAINT "vai_tro_quyen_pkey" PRIMARY KEY ("vaiTro","quyen")
);

-- CreateTable
CREATE TABLE "nguoi_dung_vai_tro" (
    "maNguoiDung" UUID NOT NULL,
    "vaiTro" TEXT NOT NULL,
    "tuLuc" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "denLuc" TIMESTAMPTZ,

    CONSTRAINT "nguoi_dung_vai_tro_pkey" PRIMARY KEY ("maNguoiDung","vaiTro")
);

-- CreateTable
CREATE TABLE "khung_gia_ve" (
    "id" SERIAL NOT NULL,
    "maTuyen" UUID NOT NULL,
    "giaToiThieu" DECIMAL(12,2) NOT NULL,
    "giaToiDa" DECIMAL(12,2) NOT NULL,
    "tuLuc" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "denLuc" TIMESTAMPTZ,

    CONSTRAINT "khung_gia_ve_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doi_soat_giao_dich" (
    "id" UUID NOT NULL,
    "maThanhToan" UUID,
    "maHoanTien" UUID,
    "soTienHeThong" DECIMAL(12,2) NOT NULL,
    "soTienDoiTac" DECIMAL(12,2) NOT NULL,
    "nguoiLap" UUID NOT NULL,
    "taoLuc" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "noiDung" TEXT NOT NULL,

    CONSTRAINT "doi_soat_giao_dich_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "khung_gia_ve_maTuyen_tuLuc_idx" ON "khung_gia_ve"("maTuyen", "tuLuc");

-- AddForeignKey
INSERT INTO phong_ban(ten) SELECT DISTINCT phong_ban FROM nhan_vien;
CREATE FUNCTION ensure_department() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO phong_ban(ten) VALUES (NEW.phong_ban) ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER department_name BEFORE INSERT OR UPDATE OF phong_ban ON nhan_vien
  FOR EACH ROW EXECUTE FUNCTION ensure_department();

ALTER TABLE "nhan_vien" ADD CONSTRAINT "nhan_vien_phong_ban_fkey" FOREIGN KEY ("phong_ban") REFERENCES "phong_ban"("ten") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vai_tro_quyen" ADD CONSTRAINT "vai_tro_quyen_vaiTro_fkey" FOREIGN KEY ("vaiTro") REFERENCES "vai_tro"("ma") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vai_tro_quyen" ADD CONSTRAINT "vai_tro_quyen_quyen_fkey" FOREIGN KEY ("quyen") REFERENCES "quyen"("ma") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nguoi_dung_vai_tro" ADD CONSTRAINT "nguoi_dung_vai_tro_maNguoiDung_fkey" FOREIGN KEY ("maNguoiDung") REFERENCES "nguoi_dung"("ma_nguoi_dung") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nguoi_dung_vai_tro" ADD CONSTRAINT "nguoi_dung_vai_tro_vaiTro_fkey" FOREIGN KEY ("vaiTro") REFERENCES "vai_tro"("ma") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "khung_gia_ve" ADD CONSTRAINT "khung_gia_ve_maTuyen_fkey" FOREIGN KEY ("maTuyen") REFERENCES "tuyen_duong"("ma_tuyen") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doi_soat_giao_dich" ADD CONSTRAINT "doi_soat_giao_dich_maThanhToan_fkey" FOREIGN KEY ("maThanhToan") REFERENCES "thanh_toan"("ma_thanh_toan") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doi_soat_giao_dich" ADD CONSTRAINT "doi_soat_giao_dich_maHoanTien_fkey" FOREIGN KEY ("maHoanTien") REFERENCES "hoan_tien"("ma_hoan_tien") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE doi_soat_giao_dich ADD CONSTRAINT exactly_one_transaction
  CHECK (num_nonnulls("maThanhToan","maHoanTien") = 1);
ALTER TABLE tuyen_tram ADD CONSTRAINT nonnegative_km CHECK(km_tich_luy >= 0);

INSERT INTO vai_tro(ma) SELECT unnest(enum_range(NULL::"ChucVu"))::text;
INSERT INTO vai_tro(ma) VALUES ('HANH_KHACH');
INSERT INTO quyen(ma) VALUES ('complaints'),('expenses'),('incidents'),('plans'),('maintenance'),('checks');
INSERT INTO vai_tro_quyen("vaiTro",quyen) VALUES
  ('CSKH','complaints'),('KE_TOAN','expenses'),('KE_TOAN','checks'),('DIEU_HANH','incidents'),
  ('DIEU_HANH','plans'),('LANH_DAO','plans'),('DOI_XE','maintenance');
INSERT INTO vai_tro_quyen("vaiTro",quyen) SELECT 'ADMIN',ma FROM quyen;
INSERT INTO nguoi_dung_vai_tro("maNguoiDung","vaiTro")
  SELECT ma_nguoi_dung,chuc_vu::text FROM nhan_vien WHERE ma_nguoi_dung IS NOT NULL;

-- Keep legacy personnel updates and permission changes in the same transaction.
CREATE FUNCTION sync_staff_grant() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    DELETE FROM nguoi_dung_vai_tro WHERE "maNguoiDung"=OLD.ma_nguoi_dung AND "vaiTro"=OLD.chuc_vu::text;
  END IF;
  IF TG_OP <> 'DELETE' AND NEW.ma_nguoi_dung IS NOT NULL THEN
    INSERT INTO nguoi_dung_vai_tro("maNguoiDung","vaiTro") VALUES (NEW.ma_nguoi_dung, NEW.chuc_vu::text)
      ON CONFLICT DO NOTHING;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER sync_staff_role AFTER INSERT OR UPDATE OF chuc_vu,ma_nguoi_dung OR DELETE ON nhan_vien
  FOR EACH ROW EXECUTE FUNCTION sync_staff_grant();

INSERT INTO khung_gia_ve("maTuyen","giaToiThieu","giaToiDa")
  SELECT ma_tuyen,gia_toi_thieu,gia_toi_da FROM tuyen_duong;
CREATE UNIQUE INDEX current_fare ON khung_gia_ve("maTuyen") WHERE "denLuc" IS NULL;
CREATE FUNCTION snapshot_fare() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND NEW.gia_toi_thieu=OLD.gia_toi_thieu AND NEW.gia_toi_da=OLD.gia_toi_da THEN
    RETURN NULL;
  END IF;
  UPDATE khung_gia_ve SET "denLuc"=now() WHERE "maTuyen"=NEW.ma_tuyen AND "denLuc" IS NULL;
  INSERT INTO khung_gia_ve("maTuyen","giaToiThieu","giaToiDa")
    VALUES (NEW.ma_tuyen,NEW.gia_toi_thieu,NEW.gia_toi_da);
  RETURN NULL;
END $$;
CREATE TRIGGER fare_history AFTER INSERT OR UPDATE OF gia_toi_thieu,gia_toi_da ON tuyen_duong
  FOR EACH ROW EXECUTE FUNCTION snapshot_fare();
