-- CreateEnum
CREATE TYPE "VaiTro" AS ENUM ('ADMIN', 'DIEU_HANH', 'BAN_VE', 'TAI_XE_PHU_XE', 'HANH_KHACH');

-- CreateEnum
CREATE TYPE "TrangThaiTaiKhoan" AS ENUM ('HOAT_DONG', 'KHOA');

-- CreateEnum
CREATE TYPE "HangThanhVien" AS ENUM ('DONG', 'BAC', 'VANG', 'KIM_CUONG');

-- CreateEnum
CREATE TYPE "KenhBan" AS ENUM ('TRUC_TUYEN', 'TAI_QUAY', 'DAI_LY');

-- CreateEnum
CREATE TYPE "TrangThaiDatVe" AS ENUM ('CHO_THANH_TOAN', 'DA_THANH_TOAN', 'HET_HAN', 'DA_HUY', 'DOI_SOAT');

-- CreateEnum
CREATE TYPE "TrangThaiChiTietDatVe" AS ENUM ('CHO_THANH_TOAN', 'DA_THANH_TOAN', 'DA_LEN_XE', 'HET_HAN', 'DA_HUY', 'DA_DOI');

-- CreateEnum
CREATE TYPE "PhuongThucThanhToan" AS ENUM ('VNPAY', 'MOMO', 'ZALOPAY', 'TIEN_MAT', 'CHUYEN_KHOAN', 'SANDBOX');

-- CreateEnum
CREATE TYPE "TrangThaiThanhToan" AS ENUM ('CHO_XU_LY', 'THANH_CONG', 'THAT_BAI', 'DOI_SOAT');

-- CreateEnum
CREATE TYPE "TrangThaiHoaDon" AS ENUM ('DA_LAP', 'DA_HUY', 'DIEU_CHINH');

-- CreateEnum
CREATE TYPE "TrangThaiVeXe" AS ENUM ('HIEU_LUC', 'DA_LEN_XE', 'DA_HUY', 'DA_DOI');

-- CreateEnum
CREATE TYPE "LoaiYeuCauDoiHuy" AS ENUM ('DOI_CHUYEN', 'HUY_VE');

-- CreateEnum
CREATE TYPE "TrangThaiYeuCauDoiHuy" AS ENUM ('CHO_XU_LY', 'CHO_THANH_TOAN_BU', 'DA_DUYET', 'TU_CHOI', 'HOAN_TAT');

-- CreateEnum
CREATE TYPE "LoaiHoanTien" AS ENUM ('HUY_VE', 'DOI_CHUYEN_CHENH_LECH', 'DOI_SOAT_DEN_MUON', 'HUY_CHUYEN_NHA_XE');

-- CreateEnum
CREATE TYPE "TrangThaiHoanTien" AS ENUM ('CHO_HOAN', 'THANH_CONG', 'LOI');

-- CreateEnum
CREATE TYPE "LoaiBienDongDiem" AS ENUM ('CONG_MUA_VE', 'DIEU_CHINH_HUY', 'DOI_UU_DAI');

-- CreateEnum
CREATE TYPE "TrangThaiKhaiThac" AS ENUM ('HOAT_DONG', 'NGUNG_KHAI_THAC');

-- CreateEnum
CREATE TYPE "LoaiXe" AS ENUM ('GHE_NGOI_29', 'GIUONG_NAM_36', 'GIUONG_NAM_45', 'LIMOUSINE_29');

-- CreateEnum
CREATE TYPE "TrangThaiXe" AS ENUM ('SAN_SANG', 'DANG_CHAY', 'NGUNG_VAN_HANH');

-- CreateEnum
CREATE TYPE "TrangThaiBaoTri" AS ENUM ('BINH_THUONG', 'DANG_BAO_TRI', 'CAN_BAO_TRI');

-- CreateEnum
CREATE TYPE "LoaiGhe" AS ENUM ('THUONG', 'VIP', 'GIUONG_NAM');

-- CreateEnum
CREATE TYPE "TrangThaiChuyenXe" AS ENUM ('NHAP', 'MO_BAN', 'SAN_SANG', 'DANG_CHAY', 'HOAN_THANH', 'DA_HUY');

-- CreateEnum
CREATE TYPE "NhiemVuChuyen" AS ENUM ('TAI_XE_CHINH', 'TAI_XE_PHU', 'PHU_XE');

-- CreateEnum
CREATE TYPE "KetQuaSoatVe" AS ENUM ('HOP_LE', 'DA_SU_DUNG', 'SAI_CHUYEN', 'CHUA_THANH_TOAN', 'DA_HUY', 'KHONG_HOP_LE');

-- CreateEnum
CREATE TYPE "TrangThaiHangKyGui" AS ENUM ('DA_TIEP_NHAN', 'DANG_VAN_CHUYEN', 'DA_DEN_BEN', 'DA_GIAO', 'DA_HUY');

-- CreateEnum
CREATE TYPE "LoaiPhuThuPhat" AS ENUM ('PHU_THU_HANH_LY', 'PHAT_VI_PHAM', 'PHU_THU_KHAC');

-- CreateEnum
CREATE TYPE "ChucVu" AS ENUM ('ADMIN', 'DIEU_HANH', 'DOI_XE', 'BAN_VE', 'CSKH', 'KHO_HANG', 'TAI_XE', 'PHU_XE', 'KE_TOAN', 'NHAN_SU', 'LANH_DAO');

-- CreateEnum
CREATE TYPE "HangBangLai" AS ENUM ('B2', 'C', 'D', 'E');

-- CreateEnum
CREATE TYPE "TrangThaiNhanSu" AS ENUM ('DANG_LAM_VIEC', 'TAM_NGHI', 'NGHI_VIEC');

-- CreateEnum
CREATE TYPE "KenhThongBao" AS ENUM ('EMAIL', 'SMS', 'PUSH_APP', 'ZALO');

-- CreateEnum
CREATE TYPE "TrangThaiThongBao" AS ENUM ('CHO_GUI', 'DA_GUI', 'THAT_BAI');

-- CreateEnum
CREATE TYPE "TrangThaiDeXuatGia" AS ENUM ('CHO_DUYET', 'DA_DUYET', 'TU_CHOI');

-- CreateEnum
CREATE TYPE "LoaiChinhSach" AS ENUM ('HUY_DOI_VE', 'GIU_GHE', 'NGHI_TAI_XE', 'TICH_DIEM', 'TANG_CUONG_XE');

-- CreateEnum
CREATE TYPE "TrangThaiChinhSach" AS ENUM ('HIEU_LUC', 'HET_HIEU_LUC');

-- CreateTable
CREATE TABLE "nguoi_dung" (
    "ma_nguoi_dung" UUID NOT NULL,
    "ten_dang_nhap" VARCHAR(128) NOT NULL,
    "mat_khau_hash" VARCHAR(255) NOT NULL,
    "vai_tro" "VaiTro" NOT NULL,
    "trang_thai" "TrangThaiTaiKhoan" NOT NULL DEFAULT 'HOAT_DONG',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "nguoi_dung_pkey" PRIMARY KEY ("ma_nguoi_dung")
);

-- CreateTable
CREATE TABLE "khach_hang" (
    "ma_khach_hang" UUID NOT NULL,
    "ma_nguoi_dung" UUID,
    "ho_ten" VARCHAR(128) NOT NULL,
    "so_dien_thoai" VARCHAR(20) NOT NULL,
    "email" VARCHAR(128),
    "cccd" VARCHAR(20),
    "hang_thanh_vien" "HangThanhVien" NOT NULL DEFAULT 'DONG',
    "tong_diem" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "khach_hang_pkey" PRIMARY KEY ("ma_khach_hang")
);

-- CreateTable
CREATE TABLE "nhan_vien" (
    "ma_nhan_vien" UUID NOT NULL,
    "ma_nguoi_dung" UUID,
    "ho_ten" VARCHAR(128) NOT NULL,
    "chuc_vu" "ChucVu" NOT NULL,
    "phong_ban" VARCHAR(64) NOT NULL,
    "so_dien_thoai" VARCHAR(20) NOT NULL,
    "hang_bang_lai" "HangBangLai",
    "ngay_het_han_bang" DATE,
    "trang_thai_nhan_su" "TrangThaiNhanSu" NOT NULL DEFAULT 'DANG_LAM_VIEC',

    CONSTRAINT "nhan_vien_pkey" PRIMARY KEY ("ma_nhan_vien")
);

-- CreateTable
CREATE TABLE "tuyen_duong" (
    "ma_tuyen" UUID NOT NULL,
    "ma_tuyen_code" VARCHAR(32) NOT NULL,
    "ben_di" VARCHAR(128) NOT NULL,
    "ben_den" VARCHAR(128) NOT NULL,
    "cu_ly" INTEGER NOT NULL,
    "gia_toi_thieu" DECIMAL(12,2) NOT NULL,
    "gia_toi_da" DECIMAL(12,2) NOT NULL,
    "trang_thai" "TrangThaiKhaiThac" NOT NULL DEFAULT 'HOAT_DONG',

    CONSTRAINT "tuyen_duong_pkey" PRIMARY KEY ("ma_tuyen")
);

-- CreateTable
CREATE TABLE "tram_dung" (
    "ma_tram" UUID NOT NULL,
    "ten_tram" VARCHAR(128) NOT NULL,
    "dia_chi" TEXT NOT NULL,
    "tinh_thanh" VARCHAR(64) NOT NULL,
    "trang_thai" "TrangThaiKhaiThac" NOT NULL DEFAULT 'HOAT_DONG',

    CONSTRAINT "tram_dung_pkey" PRIMARY KEY ("ma_tram")
);

-- CreateTable
CREATE TABLE "tuyen_tram" (
    "ma_tuyen_tram" UUID NOT NULL,
    "ma_tuyen" UUID NOT NULL,
    "ma_tram" UUID NOT NULL,
    "thu_tu_dung" INTEGER NOT NULL,
    "thoi_gian_du_kien_phut" INTEGER NOT NULL,
    "gia_tich_luy_tu_dau" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "tuyen_tram_pkey" PRIMARY KEY ("ma_tuyen_tram")
);

-- CreateTable
CREATE TABLE "xe" (
    "ma_xe" UUID NOT NULL,
    "bien_so" VARCHAR(32) NOT NULL,
    "loai_xe" "LoaiXe" NOT NULL,
    "so_tang" INTEGER NOT NULL,
    "so_cho" INTEGER NOT NULL,
    "han_dang_kiem" DATE NOT NULL,
    "tai_trong_khoang_hang" DECIMAL(10,2) NOT NULL,
    "trang_thai" "TrangThaiXe" NOT NULL DEFAULT 'SAN_SANG',
    "trang_thai_bao_tri" "TrangThaiBaoTri" NOT NULL DEFAULT 'BINH_THUONG',

    CONSTRAINT "xe_pkey" PRIMARY KEY ("ma_xe")
);

-- CreateTable
CREATE TABLE "ghe" (
    "ma_ghe" UUID NOT NULL,
    "ma_xe" UUID NOT NULL,
    "so_ghe" VARCHAR(16) NOT NULL,
    "loai_ghe" "LoaiGhe" NOT NULL,
    "vi_tri" VARCHAR(64) NOT NULL,
    "tang" INTEGER NOT NULL DEFAULT 1,
    "hang" INTEGER NOT NULL,
    "cot" INTEGER NOT NULL,

    CONSTRAINT "ghe_pkey" PRIMARY KEY ("ma_ghe")
);

-- CreateTable
CREATE TABLE "chuyen_xe" (
    "ma_chuyen" UUID NOT NULL,
    "ma_tuyen" UUID NOT NULL,
    "ma_xe" UUID NOT NULL,
    "gio_khoi_hanh" TIMESTAMPTZ NOT NULL,
    "gio_den_du_kien" TIMESTAMPTZ NOT NULL,
    "gio_di_thuc_te" TIMESTAMPTZ,
    "gio_den_thuc_te" TIMESTAMPTZ,
    "gia_ve_co_ban" DECIMAL(12,2) NOT NULL,
    "cong_don" VARCHAR(64),
    "trang_thai" "TrangThaiChuyenXe" NOT NULL DEFAULT 'NHAP',

    CONSTRAINT "chuyen_xe_pkey" PRIMARY KEY ("ma_chuyen")
);

-- CreateTable
CREATE TABLE "phan_cong_chuyen_xe" (
    "ma_phan_cong" UUID NOT NULL,
    "ma_chuyen" UUID NOT NULL,
    "ma_nhan_vien" UUID NOT NULL,
    "nhiem_vu" "NhiemVuChuyen" NOT NULL,

    CONSTRAINT "phan_cong_chuyen_xe_pkey" PRIMARY KEY ("ma_phan_cong")
);

-- CreateTable
CREATE TABLE "dat_ve" (
    "ma_dat_ve" UUID NOT NULL,
    "ma_khach_hang" UUID NOT NULL,
    "ma_chuyen" UUID NOT NULL,
    "kenh_ban" "KenhBan" NOT NULL DEFAULT 'TRUC_TUYEN',
    "tong_tien" DECIMAL(12,2) NOT NULL,
    "diem_su_dung" INTEGER NOT NULL DEFAULT 0,
    "so_tien_giam_diem" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "thoi_gian_dat" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "trang_thai" "TrangThaiDatVe" NOT NULL DEFAULT 'CHO_THANH_TOAN',
    "thoi_han_thanh_toan" TIMESTAMPTZ NOT NULL,
    "ma_token_giu_cho" VARCHAR(128),

    CONSTRAINT "dat_ve_pkey" PRIMARY KEY ("ma_dat_ve")
);

-- CreateTable
CREATE TABLE "chi_tiet_dat_ve" (
    "ma_chi_tiet" UUID NOT NULL,
    "ma_dat_ve" UUID NOT NULL,
    "ma_chuyen" UUID NOT NULL,
    "ma_ghe" UUID NOT NULL,
    "gia_ve" DECIMAL(12,2) NOT NULL,
    "trang_thai" "TrangThaiChiTietDatVe" NOT NULL DEFAULT 'CHO_THANH_TOAN',
    "ma_tram_len" UUID NOT NULL,
    "ma_tram_xuong" UUID NOT NULL,
    "thu_tu_len" INTEGER NOT NULL,
    "thu_tu_xuong" INTEGER NOT NULL,

    CONSTRAINT "chi_tiet_dat_ve_pkey" PRIMARY KEY ("ma_chi_tiet")
);

-- CreateTable
CREATE TABLE "thanh_toan" (
    "ma_thanh_toan" UUID NOT NULL,
    "ma_dat_ve" UUID NOT NULL,
    "ma_giao_dich" VARCHAR(128) NOT NULL,
    "so_tien" DECIMAL(12,2) NOT NULL,
    "phuong_thuc" "PhuongThucThanhToan" NOT NULL,
    "trang_thai" "TrangThaiThanhToan" NOT NULL DEFAULT 'CHO_XU_LY',
    "raw_payload" JSONB,
    "thoi_gian_thanh_toan" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "thanh_toan_pkey" PRIMARY KEY ("ma_thanh_toan")
);

-- CreateTable
CREATE TABLE "hoa_don" (
    "ma_hoa_don" UUID NOT NULL,
    "ma_dat_ve" UUID NOT NULL,
    "so_hoa_don" VARCHAR(64) NOT NULL,
    "so_tien" DECIMAL(12,2) NOT NULL,
    "ngay_lap" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "trang_thai" "TrangThaiHoaDon" NOT NULL DEFAULT 'DA_LAP',

    CONSTRAINT "hoa_don_pkey" PRIMARY KEY ("ma_hoa_don")
);

-- CreateTable
CREATE TABLE "ve_xe" (
    "ma_ve" UUID NOT NULL,
    "ma_chi_tiet" UUID NOT NULL,
    "ma_qr" VARCHAR(255) NOT NULL,
    "ngay_phat_hanh" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "trang_thai" "TrangThaiVeXe" NOT NULL DEFAULT 'HIEU_LUC',

    CONSTRAINT "ve_xe_pkey" PRIMARY KEY ("ma_ve")
);

-- CreateTable
CREATE TABLE "yeu_cau_doi_huy" (
    "ma_yeu_cau" UUID NOT NULL,
    "ma_ve" UUID NOT NULL,
    "loai_yeu_cau" "LoaiYeuCauDoiHuy" NOT NULL,
    "phi_xu_ly" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "chenh_lech_gia" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "ma_chuyen_moi" UUID,
    "ma_ghe_moi" UUID,
    "ma_tram_len_moi" UUID,
    "ma_tram_xuong_moi" UUID,
    "ma_ve_moi" UUID,
    "ly_do" TEXT,
    "thoi_gian" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "trang_thai" "TrangThaiYeuCauDoiHuy" NOT NULL DEFAULT 'CHO_XU_LY',
    "ma_nguoi_xu_ly" UUID,

    CONSTRAINT "yeu_cau_doi_huy_pkey" PRIMARY KEY ("ma_yeu_cau")
);

-- CreateTable
CREATE TABLE "hoan_tien" (
    "ma_hoan_tien" UUID NOT NULL,
    "ma_dat_ve" UUID NOT NULL,
    "ma_yeu_cau" UUID,
    "ma_thanh_toan" UUID NOT NULL,
    "loai_hoan" "LoaiHoanTien" NOT NULL,
    "ma_giao_dich_hoan" VARCHAR(128),
    "so_tien" DECIMAL(12,2) NOT NULL,
    "trang_thai" "TrangThaiHoanTien" NOT NULL DEFAULT 'CHO_HOAN',
    "ly_do_loi" TEXT,
    "thoi_gian_cap_nhat" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hoan_tien_pkey" PRIMARY KEY ("ma_hoan_tien")
);

-- CreateTable
CREATE TABLE "danh_gia" (
    "ma_danh_gia" UUID NOT NULL,
    "ma_ve" UUID NOT NULL,
    "so_sao" INTEGER NOT NULL,
    "noi_dung" TEXT,
    "ngay_danh_gia" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "danh_gia_pkey" PRIMARY KEY ("ma_danh_gia")
);

-- CreateTable
CREATE TABLE "nhat_ky_soat_ve" (
    "ma_nhat_ky" UUID NOT NULL,
    "ma_ve" UUID,
    "ma_chuyen" UUID NOT NULL,
    "ma_nhan_vien" UUID NOT NULL,
    "ma_qr_nhap" VARCHAR(255) NOT NULL,
    "ket_qua" "KetQuaSoatVe" NOT NULL,
    "thoi_gian_quet" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "nhat_ky_soat_ve_pkey" PRIMARY KEY ("ma_nhat_ky")
);

-- CreateTable
CREATE TABLE "hang_ky_gui" (
    "ma_hang" UUID NOT NULL,
    "ma_chuyen" UUID NOT NULL,
    "ma_dat_ve" UUID,
    "ma_van_don_qr" VARCHAR(128) NOT NULL,
    "nguoi_gui" VARCHAR(128) NOT NULL,
    "sdt_nguoi_gui" VARCHAR(20) NOT NULL,
    "nguoi_nhan" VARCHAR(128) NOT NULL,
    "sdt_nguoi_nhan" VARCHAR(20) NOT NULL,
    "khoi_luong" DECIMAL(10,2) NOT NULL,
    "phi_cuoc" DECIMAL(12,2) NOT NULL,
    "trang_thai" "TrangThaiHangKyGui" NOT NULL DEFAULT 'DA_TIEP_NHAN',
    "thoi_gian_tiep_nhan" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hang_ky_gui_pkey" PRIMARY KEY ("ma_hang")
);

-- CreateTable
CREATE TABLE "phu_thu_phat" (
    "ma_phu_thu_phat" UUID NOT NULL,
    "ma_chuyen" UUID NOT NULL,
    "ma_nhan_vien" UUID NOT NULL,
    "ma_ve" UUID,
    "loai" "LoaiPhuThuPhat" NOT NULL,
    "ly_do" TEXT NOT NULL,
    "so_tien" DECIMAL(12,2) NOT NULL,
    "thoi_gian_lap" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "phu_thu_phat_pkey" PRIMARY KEY ("ma_phu_thu_phat")
);

-- CreateTable
CREATE TABLE "lich_su_diem_thuong" (
    "ma_lich_su" UUID NOT NULL,
    "ma_khach_hang" UUID NOT NULL,
    "ma_dat_ve" UUID,
    "so_diem" INTEGER NOT NULL,
    "loai_bien_dong" "LoaiBienDongDiem" NOT NULL,
    "ma_su_kien" VARCHAR(128) NOT NULL,
    "thoi_gian" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lich_su_diem_thuong_pkey" PRIMARY KEY ("ma_lich_su")
);

-- CreateTable
CREATE TABLE "thong_bao" (
    "ma_thong_bao" UUID NOT NULL,
    "ma_nguoi_dung" UUID,
    "nguoi_nhan_lien_he" VARCHAR(128),
    "ma_chuyen" UUID,
    "ma_dat_ve" UUID,
    "kenh" "KenhThongBao" NOT NULL,
    "tieu_de" VARCHAR(255) NOT NULL,
    "noi_dung" TEXT NOT NULL,
    "ma_su_kien" VARCHAR(128) NOT NULL,
    "trang_thai" "TrangThaiThongBao" NOT NULL DEFAULT 'CHO_GUI',
    "thoi_gian_gui" TIMESTAMPTZ,

    CONSTRAINT "thong_bao_pkey" PRIMARY KEY ("ma_thong_bao")
);

-- CreateTable
CREATE TABLE "de_xuat_gia" (
    "ma_de_xuat" UUID NOT NULL,
    "ma_chuyen" UUID NOT NULL,
    "ma_nguoi_duyet" UUID,
    "gia_hien_tai" DECIMAL(12,2) NOT NULL,
    "gia_de_xuat" DECIMAL(12,2) NOT NULL,
    "ty_le_lap_day" DECIMAL(5,2) NOT NULL,
    "toc_do_ban" DECIMAL(8,2) NOT NULL,
    "ly_do_de_xuat" TEXT NOT NULL,
    "ly_do_tu_choi" TEXT,
    "trang_thai" "TrangThaiDeXuatGia" NOT NULL DEFAULT 'CHO_DUYET',
    "thoi_gian_tao" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "thoi_gian_duyet" TIMESTAMPTZ,

    CONSTRAINT "de_xuat_gia_pkey" PRIMARY KEY ("ma_de_xuat")
);

-- CreateTable
CREATE TABLE "nhat_ky_kiem_toan" (
    "ma_log" UUID NOT NULL,
    "ma_nguoi_dung" UUID,
    "hanh_dong" VARCHAR(100) NOT NULL,
    "doi_tuong" VARCHAR(64) NOT NULL,
    "ma_doi_tuong" VARCHAR(64) NOT NULL,
    "du_lieu_cu" JSONB,
    "du_lieu_moi" JSONB,
    "thoi_gian" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "nhat_ky_kiem_toan_pkey" PRIMARY KEY ("ma_log")
);

-- CreateTable
CREATE TABLE "chinh_sach_he_thong" (
    "ma_chinh_sach" UUID NOT NULL,
    "loai_chinh_sach" "LoaiChinhSach" NOT NULL,
    "ma_hieu" VARCHAR(64) NOT NULL,
    "cau_hinh_json" JSONB NOT NULL,
    "hieu_luc_tu" TIMESTAMPTZ NOT NULL,
    "hieu_luc_den" TIMESTAMPTZ,
    "trang_thai" "TrangThaiChinhSach" NOT NULL DEFAULT 'HIEU_LUC',
    "ma_nguoi_ban_hanh" UUID,

    CONSTRAINT "chinh_sach_he_thong_pkey" PRIMARY KEY ("ma_chinh_sach")
);

-- CreateIndex
CREATE UNIQUE INDEX "nguoi_dung_ten_dang_nhap_key" ON "nguoi_dung"("ten_dang_nhap");

-- CreateIndex
CREATE UNIQUE INDEX "khach_hang_ma_nguoi_dung_key" ON "khach_hang"("ma_nguoi_dung");

-- CreateIndex
CREATE INDEX "khach_hang_so_dien_thoai_idx" ON "khach_hang"("so_dien_thoai");

-- CreateIndex
CREATE UNIQUE INDEX "nhan_vien_ma_nguoi_dung_key" ON "nhan_vien"("ma_nguoi_dung");

-- CreateIndex
CREATE UNIQUE INDEX "tuyen_duong_ma_tuyen_code_key" ON "tuyen_duong"("ma_tuyen_code");

-- CreateIndex
CREATE UNIQUE INDEX "tuyen_tram_ma_tuyen_thu_tu_dung_key" ON "tuyen_tram"("ma_tuyen", "thu_tu_dung");

-- CreateIndex
CREATE UNIQUE INDEX "tuyen_tram_ma_tuyen_ma_tram_key" ON "tuyen_tram"("ma_tuyen", "ma_tram");

-- CreateIndex
CREATE UNIQUE INDEX "xe_bien_so_key" ON "xe"("bien_so");

-- CreateIndex
CREATE UNIQUE INDEX "ghe_ma_xe_so_ghe_key" ON "ghe"("ma_xe", "so_ghe");

-- CreateIndex
CREATE INDEX "chuyen_xe_ma_tuyen_gio_khoi_hanh_idx" ON "chuyen_xe"("ma_tuyen", "gio_khoi_hanh");

-- CreateIndex
CREATE INDEX "chuyen_xe_ma_xe_gio_khoi_hanh_idx" ON "chuyen_xe"("ma_xe", "gio_khoi_hanh");

-- CreateIndex
CREATE UNIQUE INDEX "phan_cong_chuyen_xe_ma_chuyen_ma_nhan_vien_key" ON "phan_cong_chuyen_xe"("ma_chuyen", "ma_nhan_vien");

-- CreateIndex
CREATE INDEX "dat_ve_trang_thai_thoi_han_thanh_toan_idx" ON "dat_ve"("trang_thai", "thoi_han_thanh_toan");

-- CreateIndex
CREATE INDEX "chi_tiet_dat_ve_ma_chuyen_ma_ghe_idx" ON "chi_tiet_dat_ve"("ma_chuyen", "ma_ghe");

-- CreateIndex
CREATE UNIQUE INDEX "thanh_toan_ma_giao_dich_key" ON "thanh_toan"("ma_giao_dich");

-- CreateIndex
CREATE UNIQUE INDEX "hoa_don_ma_dat_ve_key" ON "hoa_don"("ma_dat_ve");

-- CreateIndex
CREATE UNIQUE INDEX "hoa_don_so_hoa_don_key" ON "hoa_don"("so_hoa_don");

-- CreateIndex
CREATE UNIQUE INDEX "ve_xe_ma_chi_tiet_key" ON "ve_xe"("ma_chi_tiet");

-- CreateIndex
CREATE UNIQUE INDEX "ve_xe_ma_qr_key" ON "ve_xe"("ma_qr");

-- CreateIndex
CREATE UNIQUE INDEX "hoan_tien_ma_giao_dich_hoan_key" ON "hoan_tien"("ma_giao_dich_hoan");

-- CreateIndex
CREATE UNIQUE INDEX "danh_gia_ma_ve_key" ON "danh_gia"("ma_ve");

-- CreateIndex
CREATE INDEX "nhat_ky_soat_ve_ma_chuyen_thoi_gian_quet_idx" ON "nhat_ky_soat_ve"("ma_chuyen", "thoi_gian_quet");

-- CreateIndex
CREATE UNIQUE INDEX "hang_ky_gui_ma_van_don_qr_key" ON "hang_ky_gui"("ma_van_don_qr");

-- CreateIndex
CREATE INDEX "hang_ky_gui_ma_chuyen_trang_thai_idx" ON "hang_ky_gui"("ma_chuyen", "trang_thai");

-- CreateIndex
CREATE UNIQUE INDEX "lich_su_diem_thuong_ma_su_kien_key" ON "lich_su_diem_thuong"("ma_su_kien");

-- CreateIndex
CREATE UNIQUE INDEX "thong_bao_ma_su_kien_key" ON "thong_bao"("ma_su_kien");

-- CreateIndex
CREATE INDEX "nhat_ky_kiem_toan_doi_tuong_thoi_gian_idx" ON "nhat_ky_kiem_toan"("doi_tuong", "thoi_gian");

-- CreateIndex
CREATE UNIQUE INDEX "chinh_sach_he_thong_ma_hieu_key" ON "chinh_sach_he_thong"("ma_hieu");

-- CreateIndex
CREATE INDEX "chinh_sach_he_thong_loai_chinh_sach_trang_thai_idx" ON "chinh_sach_he_thong"("loai_chinh_sach", "trang_thai");

-- AddForeignKey
ALTER TABLE "khach_hang" ADD CONSTRAINT "khach_hang_ma_nguoi_dung_fkey" FOREIGN KEY ("ma_nguoi_dung") REFERENCES "nguoi_dung"("ma_nguoi_dung") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nhan_vien" ADD CONSTRAINT "nhan_vien_ma_nguoi_dung_fkey" FOREIGN KEY ("ma_nguoi_dung") REFERENCES "nguoi_dung"("ma_nguoi_dung") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tuyen_tram" ADD CONSTRAINT "tuyen_tram_ma_tuyen_fkey" FOREIGN KEY ("ma_tuyen") REFERENCES "tuyen_duong"("ma_tuyen") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tuyen_tram" ADD CONSTRAINT "tuyen_tram_ma_tram_fkey" FOREIGN KEY ("ma_tram") REFERENCES "tram_dung"("ma_tram") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ghe" ADD CONSTRAINT "ghe_ma_xe_fkey" FOREIGN KEY ("ma_xe") REFERENCES "xe"("ma_xe") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chuyen_xe" ADD CONSTRAINT "chuyen_xe_ma_tuyen_fkey" FOREIGN KEY ("ma_tuyen") REFERENCES "tuyen_duong"("ma_tuyen") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chuyen_xe" ADD CONSTRAINT "chuyen_xe_ma_xe_fkey" FOREIGN KEY ("ma_xe") REFERENCES "xe"("ma_xe") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phan_cong_chuyen_xe" ADD CONSTRAINT "phan_cong_chuyen_xe_ma_chuyen_fkey" FOREIGN KEY ("ma_chuyen") REFERENCES "chuyen_xe"("ma_chuyen") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phan_cong_chuyen_xe" ADD CONSTRAINT "phan_cong_chuyen_xe_ma_nhan_vien_fkey" FOREIGN KEY ("ma_nhan_vien") REFERENCES "nhan_vien"("ma_nhan_vien") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dat_ve" ADD CONSTRAINT "dat_ve_ma_khach_hang_fkey" FOREIGN KEY ("ma_khach_hang") REFERENCES "khach_hang"("ma_khach_hang") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dat_ve" ADD CONSTRAINT "dat_ve_ma_chuyen_fkey" FOREIGN KEY ("ma_chuyen") REFERENCES "chuyen_xe"("ma_chuyen") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chi_tiet_dat_ve" ADD CONSTRAINT "chi_tiet_dat_ve_ma_dat_ve_fkey" FOREIGN KEY ("ma_dat_ve") REFERENCES "dat_ve"("ma_dat_ve") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chi_tiet_dat_ve" ADD CONSTRAINT "chi_tiet_dat_ve_ma_chuyen_fkey" FOREIGN KEY ("ma_chuyen") REFERENCES "chuyen_xe"("ma_chuyen") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chi_tiet_dat_ve" ADD CONSTRAINT "chi_tiet_dat_ve_ma_ghe_fkey" FOREIGN KEY ("ma_ghe") REFERENCES "ghe"("ma_ghe") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chi_tiet_dat_ve" ADD CONSTRAINT "chi_tiet_dat_ve_ma_tram_len_fkey" FOREIGN KEY ("ma_tram_len") REFERENCES "tram_dung"("ma_tram") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chi_tiet_dat_ve" ADD CONSTRAINT "chi_tiet_dat_ve_ma_tram_xuong_fkey" FOREIGN KEY ("ma_tram_xuong") REFERENCES "tram_dung"("ma_tram") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thanh_toan" ADD CONSTRAINT "thanh_toan_ma_dat_ve_fkey" FOREIGN KEY ("ma_dat_ve") REFERENCES "dat_ve"("ma_dat_ve") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hoa_don" ADD CONSTRAINT "hoa_don_ma_dat_ve_fkey" FOREIGN KEY ("ma_dat_ve") REFERENCES "dat_ve"("ma_dat_ve") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ve_xe" ADD CONSTRAINT "ve_xe_ma_chi_tiet_fkey" FOREIGN KEY ("ma_chi_tiet") REFERENCES "chi_tiet_dat_ve"("ma_chi_tiet") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "yeu_cau_doi_huy" ADD CONSTRAINT "yeu_cau_doi_huy_ma_ve_fkey" FOREIGN KEY ("ma_ve") REFERENCES "ve_xe"("ma_ve") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "yeu_cau_doi_huy" ADD CONSTRAINT "yeu_cau_doi_huy_ma_ve_moi_fkey" FOREIGN KEY ("ma_ve_moi") REFERENCES "ve_xe"("ma_ve") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "yeu_cau_doi_huy" ADD CONSTRAINT "yeu_cau_doi_huy_ma_chuyen_moi_fkey" FOREIGN KEY ("ma_chuyen_moi") REFERENCES "chuyen_xe"("ma_chuyen") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "yeu_cau_doi_huy" ADD CONSTRAINT "yeu_cau_doi_huy_ma_ghe_moi_fkey" FOREIGN KEY ("ma_ghe_moi") REFERENCES "ghe"("ma_ghe") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "yeu_cau_doi_huy" ADD CONSTRAINT "yeu_cau_doi_huy_ma_tram_len_moi_fkey" FOREIGN KEY ("ma_tram_len_moi") REFERENCES "tram_dung"("ma_tram") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "yeu_cau_doi_huy" ADD CONSTRAINT "yeu_cau_doi_huy_ma_tram_xuong_moi_fkey" FOREIGN KEY ("ma_tram_xuong_moi") REFERENCES "tram_dung"("ma_tram") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "yeu_cau_doi_huy" ADD CONSTRAINT "yeu_cau_doi_huy_ma_nguoi_xu_ly_fkey" FOREIGN KEY ("ma_nguoi_xu_ly") REFERENCES "nguoi_dung"("ma_nguoi_dung") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hoan_tien" ADD CONSTRAINT "hoan_tien_ma_dat_ve_fkey" FOREIGN KEY ("ma_dat_ve") REFERENCES "dat_ve"("ma_dat_ve") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hoan_tien" ADD CONSTRAINT "hoan_tien_ma_yeu_cau_fkey" FOREIGN KEY ("ma_yeu_cau") REFERENCES "yeu_cau_doi_huy"("ma_yeu_cau") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hoan_tien" ADD CONSTRAINT "hoan_tien_ma_thanh_toan_fkey" FOREIGN KEY ("ma_thanh_toan") REFERENCES "thanh_toan"("ma_thanh_toan") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "danh_gia" ADD CONSTRAINT "danh_gia_ma_ve_fkey" FOREIGN KEY ("ma_ve") REFERENCES "ve_xe"("ma_ve") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nhat_ky_soat_ve" ADD CONSTRAINT "nhat_ky_soat_ve_ma_ve_fkey" FOREIGN KEY ("ma_ve") REFERENCES "ve_xe"("ma_ve") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nhat_ky_soat_ve" ADD CONSTRAINT "nhat_ky_soat_ve_ma_chuyen_fkey" FOREIGN KEY ("ma_chuyen") REFERENCES "chuyen_xe"("ma_chuyen") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nhat_ky_soat_ve" ADD CONSTRAINT "nhat_ky_soat_ve_ma_nhan_vien_fkey" FOREIGN KEY ("ma_nhan_vien") REFERENCES "nhan_vien"("ma_nhan_vien") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hang_ky_gui" ADD CONSTRAINT "hang_ky_gui_ma_chuyen_fkey" FOREIGN KEY ("ma_chuyen") REFERENCES "chuyen_xe"("ma_chuyen") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hang_ky_gui" ADD CONSTRAINT "hang_ky_gui_ma_dat_ve_fkey" FOREIGN KEY ("ma_dat_ve") REFERENCES "dat_ve"("ma_dat_ve") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phu_thu_phat" ADD CONSTRAINT "phu_thu_phat_ma_chuyen_fkey" FOREIGN KEY ("ma_chuyen") REFERENCES "chuyen_xe"("ma_chuyen") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phu_thu_phat" ADD CONSTRAINT "phu_thu_phat_ma_nhan_vien_fkey" FOREIGN KEY ("ma_nhan_vien") REFERENCES "nhan_vien"("ma_nhan_vien") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phu_thu_phat" ADD CONSTRAINT "phu_thu_phat_ma_ve_fkey" FOREIGN KEY ("ma_ve") REFERENCES "ve_xe"("ma_ve") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lich_su_diem_thuong" ADD CONSTRAINT "lich_su_diem_thuong_ma_khach_hang_fkey" FOREIGN KEY ("ma_khach_hang") REFERENCES "khach_hang"("ma_khach_hang") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lich_su_diem_thuong" ADD CONSTRAINT "lich_su_diem_thuong_ma_dat_ve_fkey" FOREIGN KEY ("ma_dat_ve") REFERENCES "dat_ve"("ma_dat_ve") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thong_bao" ADD CONSTRAINT "thong_bao_ma_nguoi_dung_fkey" FOREIGN KEY ("ma_nguoi_dung") REFERENCES "nguoi_dung"("ma_nguoi_dung") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thong_bao" ADD CONSTRAINT "thong_bao_ma_chuyen_fkey" FOREIGN KEY ("ma_chuyen") REFERENCES "chuyen_xe"("ma_chuyen") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thong_bao" ADD CONSTRAINT "thong_bao_ma_dat_ve_fkey" FOREIGN KEY ("ma_dat_ve") REFERENCES "dat_ve"("ma_dat_ve") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "de_xuat_gia" ADD CONSTRAINT "de_xuat_gia_ma_chuyen_fkey" FOREIGN KEY ("ma_chuyen") REFERENCES "chuyen_xe"("ma_chuyen") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "de_xuat_gia" ADD CONSTRAINT "de_xuat_gia_ma_nguoi_duyet_fkey" FOREIGN KEY ("ma_nguoi_duyet") REFERENCES "nguoi_dung"("ma_nguoi_dung") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nhat_ky_kiem_toan" ADD CONSTRAINT "nhat_ky_kiem_toan_ma_nguoi_dung_fkey" FOREIGN KEY ("ma_nguoi_dung") REFERENCES "nguoi_dung"("ma_nguoi_dung") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chinh_sach_he_thong" ADD CONSTRAINT "chinh_sach_he_thong_ma_nguoi_ban_hanh_fkey" FOREIGN KEY ("ma_nguoi_ban_hanh") REFERENCES "nguoi_dung"("ma_nguoi_dung") ON DELETE SET NULL ON UPDATE CASCADE;

-- BusFlow Custom Constraints & GiST Segment Exclusion
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE chi_tiet_dat_ve
  ADD CONSTRAINT chk_chi_tiet_gia_ve CHECK (gia_ve >= 0),
  ADD CONSTRAINT chk_chi_tiet_thu_tu CHECK (thu_tu_len < thu_tu_xuong),
  ADD CONSTRAINT ex_chi_tiet_dat_ve_no_overlap
  EXCLUDE USING gist (
    ma_chuyen WITH =,
    ma_ghe WITH =,
    int4range(thu_tu_len, thu_tu_xuong, '[)') WITH &&
  )
  WHERE (trang_thai IN ('CHO_THANH_TOAN', 'DA_THANH_TOAN', 'DA_LEN_XE'));

ALTER TABLE dat_ve
  ADD CONSTRAINT chk_dat_ve_amounts CHECK (tong_tien >= 0 AND diem_su_dung >= 0 AND so_tien_giam_diem >= 0);

ALTER TABLE thanh_toan
  ADD CONSTRAINT chk_thanh_toan_so_tien CHECK (so_tien > 0);

ALTER TABLE hoa_don
  ADD CONSTRAINT chk_hoa_don_so_tien CHECK (so_tien >= 0);

ALTER TABLE yeu_cau_doi_huy
  ADD CONSTRAINT chk_yeu_cau_phi CHECK (phi_xu_ly >= 0);

ALTER TABLE hoan_tien
  ADD CONSTRAINT chk_hoan_tien_so_tien CHECK (so_tien > 0);

ALTER TABLE danh_gia
  ADD CONSTRAINT chk_danh_gia_so_sao CHECK (so_sao BETWEEN 1 AND 5);

ALTER TABLE tuyen_duong
  ADD CONSTRAINT chk_tuyen_cu_ly CHECK (cu_ly > 0),
  ADD CONSTRAINT chk_tuyen_gia_bounds CHECK (gia_toi_thieu > 0 AND gia_toi_da >= gia_toi_thieu);

ALTER TABLE tuyen_tram
  ADD CONSTRAINT chk_tuyen_tram_order CHECK (thu_tu_dung >= 1 AND thoi_gian_du_kien_phut >= 0);

ALTER TABLE xe
  ADD CONSTRAINT chk_xe_bounds CHECK (so_tang IN (1, 2) AND so_cho > 0 AND tai_trong_khoang_hang >= 0);

ALTER TABLE chuyen_xe
  ADD CONSTRAINT chk_chuyen_thoi_gian CHECK (gio_den_du_kien > gio_khoi_hanh),
  ADD CONSTRAINT chk_chuyen_gia_co_ban CHECK (gia_ve_co_ban > 0);

ALTER TABLE hang_ky_gui
  ADD CONSTRAINT chk_hang_ky_gui_bounds CHECK (khoi_luong > 0 AND phi_cuoc >= 0);

ALTER TABLE phu_thu_phat
  ADD CONSTRAINT chk_phu_thu_phat_so_tien CHECK (so_tien > 0);
