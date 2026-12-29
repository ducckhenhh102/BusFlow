-- AlterTable
ALTER TABLE "tuyen_tram" ADD COLUMN     "km_tich_luy" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "de_xuat_gia" ADD COLUMN     "nguoiLap" UUID;

-- CreateTable
CREATE TABLE "khieu_nai" (
    "id" UUID NOT NULL,
    "maKhachHang" UUID NOT NULL,
    "maVe" UUID NOT NULL,
    "noiDung" TEXT NOT NULL,
    "taoLuc" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nguoiXuLy" UUID,
    "ketQua" TEXT,
    "dongLuc" TIMESTAMPTZ,

    CONSTRAINT "khieu_nai_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "su_co_van_hanh" (
    "id" UUID NOT NULL,
    "maChuyen" UUID NOT NULL,
    "noiDung" TEXT NOT NULL,
    "nguoiLap" UUID NOT NULL,
    "taoLuc" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ketQua" TEXT,
    "dongLuc" TIMESTAMPTZ,

    CONSTRAINT "su_co_van_hanh_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chi_phi_van_hanh" (
    "id" UUID NOT NULL,
    "maChuyen" UUID NOT NULL,
    "noiDung" TEXT NOT NULL,
    "soTien" DECIMAL(14,0) NOT NULL,
    "maChungTu" TEXT NOT NULL,
    "nguoiLap" UUID NOT NULL,
    "taoLuc" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chi_phi_van_hanh_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ke_hoach_van_tai" (
    "id" UUID NOT NULL,
    "maTuyen" UUID NOT NULL,
    "noiDung" TEXT NOT NULL,
    "soChuyen" INTEGER NOT NULL,
    "tuNgay" TIMESTAMPTZ NOT NULL,
    "denNgay" TIMESTAMPTZ NOT NULL,
    "nguoiLap" UUID NOT NULL,
    "taoLuc" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nguoiDuyet" UUID,
    "dongLuc" TIMESTAMPTZ,
    "ketQua" TEXT,
    "daDuyet" BOOLEAN,

    CONSTRAINT "ke_hoach_van_tai_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bao_tri_xe" (
    "id" UUID NOT NULL,
    "maXe" UUID NOT NULL,
    "noiDung" TEXT NOT NULL,
    "nguoiLap" UUID NOT NULL,
    "taoLuc" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dongLuc" TIMESTAMPTZ,
    "ketQua" TEXT,

    CONSTRAINT "bao_tri_xe_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "khieu_nai_maKhachHang_taoLuc_idx" ON "khieu_nai"("maKhachHang", "taoLuc");

-- CreateIndex
CREATE INDEX "su_co_van_hanh_maChuyen_idx" ON "su_co_van_hanh"("maChuyen");

-- CreateIndex
CREATE UNIQUE INDEX "chi_phi_van_hanh_maChungTu_key" ON "chi_phi_van_hanh"("maChungTu");

-- CreateIndex
CREATE INDEX "chi_phi_van_hanh_maChuyen_idx" ON "chi_phi_van_hanh"("maChuyen");

-- CreateIndex
CREATE INDEX "bao_tri_xe_maXe_idx" ON "bao_tri_xe"("maXe");

-- AddForeignKey
ALTER TABLE "khieu_nai" ADD CONSTRAINT "khieu_nai_maKhachHang_fkey" FOREIGN KEY ("maKhachHang") REFERENCES "khach_hang"("ma_khach_hang") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "khieu_nai" ADD CONSTRAINT "khieu_nai_maVe_fkey" FOREIGN KEY ("maVe") REFERENCES "ve_xe"("ma_ve") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "su_co_van_hanh" ADD CONSTRAINT "su_co_van_hanh_maChuyen_fkey" FOREIGN KEY ("maChuyen") REFERENCES "chuyen_xe"("ma_chuyen") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chi_phi_van_hanh" ADD CONSTRAINT "chi_phi_van_hanh_maChuyen_fkey" FOREIGN KEY ("maChuyen") REFERENCES "chuyen_xe"("ma_chuyen") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ke_hoach_van_tai" ADD CONSTRAINT "ke_hoach_van_tai_maTuyen_fkey" FOREIGN KEY ("maTuyen") REFERENCES "tuyen_duong"("ma_tuyen") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bao_tri_xe" ADD CONSTRAINT "bao_tri_xe_maXe_fkey" FOREIGN KEY ("maXe") REFERENCES "xe"("ma_xe") ON DELETE RESTRICT ON UPDATE CASCADE;
