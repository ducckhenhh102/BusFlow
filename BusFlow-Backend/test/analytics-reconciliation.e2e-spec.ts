import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomBytes, randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';

describe('Phase 4 Task 2: Accounting Reconciliation & Operational KPIs', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let keToanToken: string;
  let lanhDaoToken: string;

  let doiSoatDatVe: string;
  let tripMissingActualArrival: string;
  let baseline: {
    doanhThuVeThuan: number;
    doanhThuHangKyGui: number;
    doanhThuPhuThuPhat: number;
    tongDoanhThuThuan: number;
    khoanDoiSoat: { tongTienDoiSoat: number };
  };
  const fromIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const toIso = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  const expectedConfirmedMinusRefunds = 300000 - 100000;
  const expectedCargoTotal = 55000;
  const expectedSurchargeTotal = 40000;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const login = async (tenDangNhap: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ tenDangNhap, matKhau: 'BusFlow@2026!' });
      return res.body.accessToken as string;
    };
    keToanToken = await login('ketoan');
    lanhDaoToken = await login('lanhdao');

    const baseRes = await request(app.getHttpServer())
      .get(`/api/v1/analytics/revenue?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`)
      .set('Authorization', `Bearer ${keToanToken}`)
      .expect(200);
    baseline = baseRes.body;

    const route = await prisma.tuyenDuong.findUniqueOrThrow({ where: { maTuyenCode: 'HN-HP' } });
    const bus = await prisma.xe.findUniqueOrThrow({ where: { bienSo: '29B-400.04' } });
    const kh = await prisma.khachHang.findFirstOrThrow();
    const nv = await prisma.nhanVien.findFirstOrThrow();

    const now = new Date();
    const trip = await prisma.chuyenXe.create({
      data: {
        maTuyen: route.maTuyen,
        maXe: bus.maXe,
        gioKhoiHanh: now,
        gioDenDuKien: new Date(now.getTime() + 3 * 3600 * 1000),
        gioDiThucTe: now,
        gioDenThucTe: null, // missing actual arrival -> MUST be CHUA_DU_LIEU
        giaVeCoBan: 300000,
        trangThai: 'HOAN_THANH',
      },
    });
    tripMissingActualArrival = trip.maChuyen;

    // 1. Confirmed payment 300k + partial refund 100k => net 200k
    const dvOk = await prisma.datVe.create({
      data: {
        maKhachHang: kh.maKhachHang,
        maChuyen: trip.maChuyen,
        kenhBan: 'TRUC_TUYEN',
        tongTien: 300000,
        trangThai: 'DA_THANH_TOAN',
        thoiHanThanhToan: now,
      },
    });
    const payOk = await prisma.thanhToan.create({
      data: {
        maDatVe: dvOk.maDatVe,
        phuongThuc: 'SANDBOX',
        soTien: 300000,
        maGiaoDich: `AR-OK-${randomUUID()}`,
        trangThai: 'THANH_CONG',
        thoiGianThanhToan: now,
      },
    });
    await prisma.hoanTien.create({
      data: {
        maDatVe: dvOk.maDatVe,
        maThanhToan: payOk.maThanhToan,
        loaiHoan: 'HUY_VE',
        soTien: 100000,
        trangThai: 'THANH_CONG',
      },
    });

    // 2. Failed payment 999k -> MUST be excluded from revenue
    await prisma.thanhToan.create({
      data: {
        maDatVe: dvOk.maDatVe,
        phuongThuc: 'SANDBOX',
        soTien: 999000,
        maGiaoDich: `AR-FAIL-${randomUUID()}`,
        trangThai: 'THAT_BAI',
        thoiGianThanhToan: now,
      },
    });

    // 3. DOI_SOAT booking + payment 250k -> MUST be excluded from doanhThuVeThuan
    const dvDoiSoat = await prisma.datVe.create({
      data: {
        maKhachHang: kh.maKhachHang,
        maChuyen: trip.maChuyen,
        kenhBan: 'TRUC_TUYEN',
        tongTien: 250000,
        trangThai: 'DOI_SOAT',
        thoiHanThanhToan: now,
      },
    });
    doiSoatDatVe = dvDoiSoat.maDatVe;
    await prisma.thanhToan.create({
      data: {
        maDatVe: dvDoiSoat.maDatVe,
        phuongThuc: 'SANDBOX',
        soTien: 250000,
        maGiaoDich: `AR-DS-${randomUUID()}`,
        trangThai: 'DOI_SOAT',
        thoiGianThanhToan: now,
      },
    });

    // 4. Cargo 55k + Surcharge 40k
    await prisma.hangKyGui.create({
      data: {
        maChuyen: trip.maChuyen,
        maVanDonQr: `BFC.AR.${randomBytes(4).toString('hex')}`,
        nguoiGui: 'G',
        sdtNguoiGui: '0901',
        nguoiNhan: 'N',
        sdtNguoiNhan: '0902',
        khoiLuong: 5,
        phiCuoc: expectedCargoTotal,
        trangThai: 'DA_TIEP_NHAN',
      },
    });
    await prisma.phuThuPhat.create({
      data: {
        maChuyen: trip.maChuyen,
        maNhanVien: nv.maNhanVien,
        loai: 'PHU_THU_HANH_LY',
        lyDo: 'Hanh ly qua co',
        soTien: expectedSurchargeTotal,
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('excludes THAT_BAI and DOI_SOAT payments from doanhThuVeThuan and reports cargo/surcharges separately', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/analytics/revenue?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`)
      .set('Authorization', `Bearer ${keToanToken}`)
      .expect(200);

    expect(res.body.doanhThuVeThuan - baseline.doanhThuVeThuan).toBe(expectedConfirmedMinusRefunds);
    expect(res.body.doanhThuHangKyGui - baseline.doanhThuHangKyGui).toBe(expectedCargoTotal);
    expect(res.body.doanhThuPhuThuPhat - baseline.doanhThuPhuThuPhat).toBe(expectedSurchargeTotal);
    expect(res.body.tongDoanhThuThuan - baseline.tongDoanhThuThuan).toBe(
      expectedConfirmedMinusRefunds + expectedCargoTotal + expectedSurchargeTotal,
    );
    expect(res.body.khoanDoiSoat.tongTienDoiSoat - baseline.khoanDoiSoat.tongTienDoiSoat).toBe(250000);
  });

  it('resolves DOI_SOAT booking via direct refund (maYeuCau = null, loaiHoan = DOI_SOAT_DEN_MUON) and logs AuditLog', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/payments/reconciliation/${doiSoatDatVe}/refund`)
      .set('Authorization', `Bearer ${keToanToken}`)
      .send({ lyDo: 'Hoan tien thanh toan den muon' })
      .expect(201);

    expect(res.body.maYeuCau).toBeNull();
    expect(res.body.loaiHoan).toBe('DOI_SOAT_DEN_MUON');
    expect(
      await prisma.nhatKyKiemToan.count({ where: { hanhDong: 'RECONCILE_DOI_SOAT_REFUND', maDoiTuong: res.body.maHoanTien } }),
    ).toBe(1);
  });

  it('labels completed trip with null gioDenThucTe as CHUA_DU_LIEU instead of guessing on-time KPI', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/analytics/operations?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`)
      .set('Authorization', `Bearer ${lanhDaoToken}`)
      .expect(200);

    const missingRow = res.body.trips.find((t: any) => t.maChuyen === tripMissingActualArrival);
    expect(missingRow).toBeDefined();
    expect(missingRow.chiSoDungGio).toBe('CHUA_DU_LIEU');
  });
});
