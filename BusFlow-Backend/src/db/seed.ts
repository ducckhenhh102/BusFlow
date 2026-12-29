import {
  ChucVu,
  HangBangLai,
  LoaiChinhSach,
  LoaiGhe,
  LoaiXe,
  NhiemVuChuyen,
  PrismaClient,
  TrangThaiChuyenXe,
  VaiTro,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function seed() {
  const passwordHash = await bcrypt.hash('BusFlow@2026!', 10);

  // 1. Seed Users & Staff for all roles/positions + 1 sample passenger
  const staffAccounts: Array<{
    username: string;
    vaiTro: VaiTro;
    hoTen: string;
    chucVu: ChucVu;
    phongBan: string;
    sdt: string;
    hangBangLai?: HangBangLai;
    ngayHetHanBang?: Date;
  }> = [
    {
      username: 'admin',
      vaiTro: VaiTro.ADMIN,
      hoTen: 'Quản Trị Viên Hệ Thống',
      chucVu: ChucVu.ADMIN,
      phongBan: 'Phòng CNTT',
      sdt: '0901000001',
    },
    {
      username: 'lanhdao',
      vaiTro: VaiTro.ADMIN,
      hoTen: 'Nguyễn Văn Giám Đốc',
      chucVu: ChucVu.LANH_DAO,
      phongBan: 'Ban giám đốc',
      sdt: '0901000002',
    },
    {
      username: 'ketoan',
      vaiTro: VaiTro.ADMIN,
      hoTen: 'Trần Thị Kế Toán',
      chucVu: ChucVu.KE_TOAN,
      phongBan: 'Phòng Kế toán – Tài chính',
      sdt: '0901000003',
    },
    {
      username: 'nhansu',
      vaiTro: VaiTro.ADMIN,
      hoTen: 'Lê Thị Nhân Sự',
      chucVu: ChucVu.NHAN_SU,
      phongBan: 'Phòng Nhân sự – Hành chính',
      sdt: '0901000004',
    },
    {
      username: 'dieuhanh',
      vaiTro: VaiTro.DIEU_HANH,
      hoTen: 'Phạm Văn Điều Hành',
      chucVu: ChucVu.DIEU_HANH,
      phongBan: 'Phòng Điều hành vận tải',
      sdt: '0901000005',
    },
    {
      username: 'doixe',
      vaiTro: VaiTro.DIEU_HANH,
      hoTen: 'Hoàng Văn Đội Xe',
      chucVu: ChucVu.DOI_XE,
      phongBan: 'Phòng Quản lý đội xe',
      sdt: '0901000006',
    },
    {
      username: 'banve',
      vaiTro: VaiTro.BAN_VE,
      hoTen: 'Đỗ Thị Bán Vé',
      chucVu: ChucVu.BAN_VE,
      phongBan: 'Phòng Kinh doanh & Bán vé',
      sdt: '0901000007',
    },
    {
      username: 'cskh',
      vaiTro: VaiTro.BAN_VE,
      hoTen: 'Vũ Thị CSKH',
      chucVu: ChucVu.CSKH,
      phongBan: 'Phòng Kinh doanh & Bán vé',
      sdt: '0901000008',
    },
    {
      username: 'khohang',
      vaiTro: VaiTro.BAN_VE,
      hoTen: 'Bùi Văn Kho Hàng',
      chucVu: ChucVu.KHO_HANG,
      phongBan: 'Kho bến xe',
      sdt: '0901000009',
    },
    {
      username: 'taixe1',
      vaiTro: VaiTro.TAI_XE_PHU_XE,
      hoTen: 'Nguyễn Tài Xế E',
      chucVu: ChucVu.TAI_XE,
      phongBan: 'Đội xe liên tỉnh',
      sdt: '0901000010',
      hangBangLai: HangBangLai.E,
      ngayHetHanBang: new Date('2028-12-31'),
    },
    {
      username: 'taixe2',
      vaiTro: VaiTro.TAI_XE_PHU_XE,
      hoTen: 'Trần Tài Xế D',
      chucVu: ChucVu.TAI_XE,
      phongBan: 'Đội xe liên tỉnh',
      sdt: '0901000011',
      hangBangLai: HangBangLai.D,
      ngayHetHanBang: new Date('2028-06-30'),
    },
    {
      username: 'phuxe1',
      vaiTro: VaiTro.TAI_XE_PHU_XE,
      hoTen: 'Phạm Phụ Xe 1',
      chucVu: ChucVu.PHU_XE,
      phongBan: 'Đội xe liên tỉnh',
      sdt: '0901000012',
    },
  ];

  const adminUser = await prisma.nguoiDung.upsert({
    where: { tenDangNhap: 'admin' },
    update: {},
    create: {
      tenDangNhap: 'admin',
      matKhauHash: passwordHash,
      vaiTro: VaiTro.ADMIN,
    },
  });

  const staffByUsername = new Map<string, string>();
  for (const s of staffAccounts) {
    const user = await prisma.nguoiDung.upsert({
      where: { tenDangNhap: s.username },
      update: {},
      create: {
        tenDangNhap: s.username,
        matKhauHash: passwordHash,
        vaiTro: s.vaiTro,
      },
    });
    const nv = await prisma.nhanVien.upsert({
      where: { maNguoiDung: user.maNguoiDung },
      update: {},
      create: {
        maNguoiDung: user.maNguoiDung,
        hoTen: s.hoTen,
        chucVu: s.chucVu,
        phongBan: s.phongBan,
        soDienThoai: s.sdt,
        hangBangLai: s.hangBangLai ?? null,
        ngayHetHanBang: s.ngayHetHanBang ?? null,
      },
    });
    staffByUsername.set(s.username, nv.maNhanVien);
  }

  const passengerUser = await prisma.nguoiDung.upsert({
    where: { tenDangNhap: '0912345678' },
    update: {},
    create: {
      tenDangNhap: '0912345678',
      matKhauHash: passwordHash,
      vaiTro: VaiTro.HANH_KHACH,
    },
  });
  await prisma.khachHang.upsert({
    where: { maNguoiDung: passengerUser.maNguoiDung },
    update: {},
    create: {
      maNguoiDung: passengerUser.maNguoiDung,
      hoTen: 'Nguyễn Quang Đức',
      soDienThoai: '0912345678',
      email: 'khach@busflow.vn',
    },
  });

  // 2. Seed System Policies
  const defaultPolicies: Array<{
    loaiChinhSach: LoaiChinhSach;
    maHieu: string;
    cauHinhJson: object;
  }> = [
    {
      loaiChinhSach: LoaiChinhSach.HUY_DOI_VE,
      maHieu: 'CS-HDV-2026-01',
      cauHinhJson: { tiers: [{ minHours: 24, feePercent: 10 }, { minHours: 4, feePercent: 30 }], minHoursBeforeDeparture: 4, maxReschedulesPerTicket: 1 },
    },
    {
      loaiChinhSach: LoaiChinhSach.GIU_GHE,
      maHieu: 'CS-GG-2026-01',
      cauHinhJson: { ttlSeconds: 600 },
    },
    {
      loaiChinhSach: LoaiChinhSach.NGHI_TAI_XE,
      maHieu: 'CS-NTD-2026-01',
      cauHinhJson: { minRestHours: 4 },
    },
    {
      loaiChinhSach: LoaiChinhSach.TICH_DIEM,
      maHieu: 'CS-TD-2026-01',
      cauHinhJson: { earnPerVnd: 100000, vndPerPoint: 1000, maxRedeemPercent: 50 },
    },
    {
      loaiChinhSach: LoaiChinhSach.TANG_CUONG_XE,
      maHieu: 'CS-TCX-2026-01',
      cauHinhJson: { occupancyThresholdPercent: 85 },
    },
  ];

  for (const p of defaultPolicies) {
    await prisma.chinhSachHeThong.upsert({
      where: { maHieu: p.maHieu },
      update: {},
      create: {
        loaiChinhSach: p.loaiChinhSach,
        maHieu: p.maHieu,
        cauHinhJson: p.cauHinhJson,
        hieuLucTu: new Date('2026-01-01T00:00:00Z'),
        maNguoiBanHanh: adminUser.maNguoiDung,
      },
    });
  }

  // 3. Seed Stops, Routes & Ordered Stops
  const stopData = [
    { key: 'MY_DINH', tenTram: 'Bến xe Mỹ Đình', diaChi: '20 Phạm Hùng, Nam Từ Liêm', tinhThanh: 'Hà Nội' },
    { key: 'GIAP_BAT', tenTram: 'Bến xe Giáp Bát', diaChi: 'Giải Phóng, Hoàng Mai', tinhThanh: 'Hà Nội' },
    { key: 'HAI_DUONG', tenTram: 'Trạm dừng TP Hải Dương', diaChi: 'Ngã tư Quán Gỏi, QL5', tinhThanh: 'Hải Dương' },
    { key: 'VINH_NIEM', tenTram: 'Bến xe Vĩnh Niệm', diaChi: 'Lê Chân', tinhThanh: 'Hải Phòng' },
    { key: 'NINH_BINH', tenTram: 'Bến xe Ninh Bình', diaChi: 'Lê Đại Hành', tinhThanh: 'Ninh Bình' },
    { key: 'THANH_HOA', tenTram: 'Bến xe Phía Bắc Thanh Hóa', diaChi: 'Đông Hải', tinhThanh: 'Thanh Hóa' },
    { key: 'VINH', tenTram: 'Bến xe Bắc Vinh', diaChi: 'Xã Nghi Kim', tinhThanh: 'Nghệ An' },
    { key: 'LAO_CAI', tenTram: 'Bến xe Lào Cai', diaChi: 'Phố Mới', tinhThanh: 'Lào Cai' },
    { key: 'SAPA', tenTram: 'Bến xe Sa Pa', diaChi: 'Điện Biên Phủ, Sa Pa', tinhThanh: 'Lào Cai' },
  ];

  const stopIds = new Map<string, string>();
  for (const st of stopData) {
    const existing = await prisma.tramDung.findFirst({ where: { tenTram: st.tenTram } });
    if (existing) {
      stopIds.set(st.key, existing.maTram);
    } else {
      const created = await prisma.tramDung.create({
        data: { tenTram: st.tenTram, diaChi: st.diaChi, tinhThanh: st.tinhThanh },
      });
      stopIds.set(st.key, created.maTram);
    }
  }

  const routesDef = [
    {
      code: 'HN-HP',
      benDi: 'Hà Nội',
      benDen: 'Hải Phòng',
      cuLy: 120,
      giaToiThieu: 100000,
      giaToiDa: 280000,
      stops: [
        { key: 'GIAP_BAT', order: 1, minutes: 0, cumFare: 0 },
        { key: 'HAI_DUONG', order: 2, minutes: 60, cumFare: 80000 },
        { key: 'VINH_NIEM', order: 3, minutes: 120, cumFare: 150000 },
      ],
    },
    {
      code: 'HN-VINH',
      benDi: 'Hà Nội',
      benDen: 'Vinh',
      cuLy: 310,
      giaToiThieu: 220000,
      giaToiDa: 480000,
      stops: [
        { key: 'GIAP_BAT', order: 1, minutes: 0, cumFare: 0 },
        { key: 'NINH_BINH', order: 2, minutes: 95, cumFare: 120000 },
        { key: 'THANH_HOA', order: 3, minutes: 180, cumFare: 200000 },
        { key: 'VINH', order: 4, minutes: 330, cumFare: 300000 },
      ],
    },
    {
      code: 'HN-SAPA',
      benDi: 'Hà Nội',
      benDen: 'Sa Pa',
      cuLy: 320,
      giaToiThieu: 250000,
      giaToiDa: 550000,
      stops: [
        { key: 'MY_DINH', order: 1, minutes: 0, cumFare: 0 },
        { key: 'LAO_CAI', order: 2, minutes: 260, cumFare: 280000 },
        { key: 'SAPA', order: 3, minutes: 330, cumFare: 350000 },
      ],
    },
  ];

  const routeIds = new Map<string, string>();
  for (const r of routesDef) {
    const route = await prisma.tuyenDuong.upsert({
      where: { maTuyenCode: r.code },
      update: {},
      create: {
        maTuyenCode: r.code,
        benDi: r.benDi,
        benDen: r.benDen,
        cuLy: r.cuLy,
        giaToiThieu: r.giaToiThieu,
        giaToiDa: r.giaToiDa,
      },
    });
    routeIds.set(r.code, route.maTuyen);
    for (const s of r.stops) {
      await prisma.tuyenTram.upsert({
        where: { maTuyen_thuTuDung: { maTuyen: route.maTuyen, thuTuDung: s.order } },
        update: {},
        create: {
          maTuyen: route.maTuyen,
          maTram: stopIds.get(s.key)!,
          thuTuDung: s.order,
          thoiGianDuKienPhut: s.minutes,
          kmTichLuy: ({ 'HN-HP': [0,60,120], 'HN-VINH': [0,95,160,310], 'HN-SAPA': [0,285,320] } as Record<string,number[]>)[r.code]?.[s.order-1],
          giaTichLuyTuDau: s.cumFare,
        },
      });
    }
  }

  // 4. Seed 4 Vehicles + Seat Matrices
  const vehiclesDef: Array<{
    bienSo: string;
    loaiXe: LoaiXe;
    soTang: number;
    soCho: number;
    taiTrong: number;
  }> = [
    { bienSo: '29B-100.01', loaiXe: LoaiXe.LIMOUSINE_29, soTang: 1, soCho: 29, taiTrong: 800 },
    { bienSo: '29B-200.02', loaiXe: LoaiXe.GIUONG_NAM_36, soTang: 2, soCho: 36, taiTrong: 1200 },
    { bienSo: '29B-300.03', loaiXe: LoaiXe.GIUONG_NAM_45, soTang: 2, soCho: 45, taiTrong: 1500 },
    { bienSo: '29B-400.04', loaiXe: LoaiXe.GHE_NGOI_29, soTang: 1, soCho: 29, taiTrong: 700 },
  ];

  const vehicleIds = new Map<string, string>();
  for (const v of vehiclesDef) {
    let xe = await prisma.xe.findUnique({ where: { bienSo: v.bienSo } });
    if (!xe) {
      xe = await prisma.xe.create({
        data: {
          bienSo: v.bienSo,
          loaiXe: v.loaiXe,
          soTang: v.soTang,
          soCho: v.soCho,
          hanDangKiem: new Date('2028-12-31'),
          taiTrongKhoangHang: v.taiTrong,
        },
      });

      const seats = [];
      if (v.loaiXe === LoaiXe.LIMOUSINE_29 || v.loaiXe === LoaiXe.GHE_NGOI_29) {
        const prefix = v.loaiXe === LoaiXe.LIMOUSINE_29 ? 'V' : 'A';
        const loaiGhe = v.loaiXe === LoaiXe.LIMOUSINE_29 ? LoaiGhe.VIP : LoaiGhe.THUONG;
        for (let i = 1; i <= 29; i++) {
          const hang = Math.ceil(i / 4);
          const cot = ((i - 1) % 4) + 1;
          seats.push({
            maXe: xe.maXe,
            soGhe: `${prefix}${i}`,
            loaiGhe,
            viTri: `T1-H${hang}-C${cot}`,
            tang: 1,
            hang,
            cot,
          });
        }
      } else {
        const f1Count = v.loaiXe === LoaiXe.GIUONG_NAM_36 ? 18 : 23;
        const f2Count = v.soCho - f1Count;
        for (let i = 1; i <= f1Count; i++) {
          const hang = Math.ceil(i / 3);
          const cot = ((i - 1) % 3) + 1;
          seats.push({
            maXe: xe.maXe,
            soGhe: `A${i}`,
            loaiGhe: LoaiGhe.GIUONG_NAM,
            viTri: `T1-H${hang}-C${cot}`,
            tang: 1,
            hang,
            cot,
          });
        }
        for (let i = 1; i <= f2Count; i++) {
          const hang = Math.ceil(i / 3);
          const cot = ((i - 1) % 3) + 1;
          seats.push({
            maXe: xe.maXe,
            soGhe: `B${i}`,
            loaiGhe: LoaiGhe.GIUONG_NAM,
            viTri: `T2-H${hang}-C${cot}`,
            tang: 2,
            hang,
            cot,
          });
        }
      }
      await prisma.ghe.createMany({ data: seats });
    }
    vehicleIds.set(v.bienSo, xe.maXe);
  }

  // 5. Seed Sample Upcoming Trips & Assignments idempotently (per-item deterministic IDs)
  const SEED_TRIP_1_ID = '00000000-0000-4000-8000-000000000101';
  const SEED_TRIP_2_ID = '00000000-0000-4000-8000-000000000102';

  const sampleTrips = [
    {
      maChuyen: SEED_TRIP_1_ID,
      maTuyen: routeIds.get('HN-HP')!,
      maXe: vehicleIds.get('29B-100.01')!,
      gioKhoiHanh: new Date('2027-01-15T01:00:00.000Z'),
      gioDenDuKien: new Date('2027-01-15T03:00:00.000Z'),
      giaVeCoBan: 150000,
      congDon: 'Cổng A1',
      trangThai: TrangThaiChuyenXe.MO_BAN,
      assignments: [
        { maNhanVien: staffByUsername.get('taixe2')!, nhiemVu: NhiemVuChuyen.TAI_XE_CHINH },
        { maNhanVien: staffByUsername.get('phuxe1')!, nhiemVu: NhiemVuChuyen.PHU_XE },
      ],
    },
    {
      maChuyen: SEED_TRIP_2_ID,
      maTuyen: routeIds.get('HN-VINH')!,
      maXe: vehicleIds.get('29B-200.02')!,
      gioKhoiHanh: new Date('2027-01-15T03:00:00.000Z'),
      gioDenDuKien: new Date('2027-01-15T08:30:00.000Z'),
      giaVeCoBan: 300000,
      congDon: 'Cổng B2',
      trangThai: TrangThaiChuyenXe.MO_BAN,
      assignments: [
        { maNhanVien: staffByUsername.get('taixe1')!, nhiemVu: NhiemVuChuyen.TAI_XE_CHINH },
      ],
    },
  ];

  await prisma.$transaction(async (tx) => {
    for (const t of sampleTrips) {
      await tx.chuyenXe.upsert({
        where: { maChuyen: t.maChuyen },
        update: {},
        create: {
          maChuyen: t.maChuyen,
          maTuyen: t.maTuyen,
          maXe: t.maXe,
          gioKhoiHanh: t.gioKhoiHanh,
          gioDenDuKien: t.gioDenDuKien,
          giaVeCoBan: t.giaVeCoBan,
          congDon: t.congDon,
          trangThai: t.trangThai,
        },
      });
      for (const a of t.assignments) {
        await tx.phanCongChuyenXe.upsert({
          where: {
            maChuyen_maNhanVien: {
              maChuyen: t.maChuyen,
              maNhanVien: a.maNhanVien,
            },
          },
          update: {},
          create: {
            maChuyen: t.maChuyen,
            maNhanVien: a.maNhanVien,
            nhiemVu: a.nhiemVu,
          },
        });
      }
    }
  });

  console.log('Seed completed cleanly.');
}

seed()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
