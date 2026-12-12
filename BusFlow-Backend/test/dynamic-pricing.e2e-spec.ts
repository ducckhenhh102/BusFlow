import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';

describe('Phase 4 Task 3: Dynamic Pricing Engine & Leadership Approval', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dieuHanhToken: string;
  let lanhDaoToken: string;

  let lowDataTrip: string;
  let highDemandTrip: string;
  let routeMinPrice: number;
  let routeMaxPrice: number;
  const initialPrice = 240000;
  const existingLockedFare = 240000;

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
    dieuHanhToken = await login('dieuhanh');
    lanhDaoToken = await login('lanhdao');

    const bus = await prisma.xe.findUniqueOrThrow({
      where: { bienSo: '29B-400.04' },
      include: { ghes: { orderBy: { soGhe: 'asc' } } },
    });
    const kh = await prisma.khachHang.findFirstOrThrow();

    // Route 1: Low-data route with only 4 completed trips (< 5)
    const lowRoute = await prisma.tuyenDuong.create({
      data: {
        maTuyenCode: `DP-LOW-${Date.now().toString().slice(-4)}`,
        benDi: 'A',
        benDen: 'B',
        cuLy: 120,
        giaToiThieu: 100000,
        giaToiDa: 250000,
      },
    });
    for (let i = 0; i < 4; i++) {
      const dep = new Date(Date.now() - (i + 2) * 24 * 3600 * 1000);
      await prisma.chuyenXe.create({
        data: {
          maTuyen: lowRoute.maTuyen,
          maXe: bus.maXe,
          gioKhoiHanh: dep,
          gioDenDuKien: new Date(dep.getTime() + 3 * 3600 * 1000),
          giaVeCoBan: 150000,
          trangThai: 'HOAN_THANH',
        },
      });
    }
    const lowDep = new Date(Date.now() + 80 * 24 * 3600 * 1000);
    lowDataTrip = (
      await prisma.chuyenXe.create({
        data: {
          maTuyen: lowRoute.maTuyen,
          maXe: bus.maXe,
          gioKhoiHanh: lowDep,
          gioDenDuKien: new Date(lowDep.getTime() + 3 * 3600 * 1000),
          giaVeCoBan: 150000,
          trangThai: 'MO_BAN',
        },
      })
    ).maChuyen;

    // Route 2: High-demand route with >= 5 completed trips & 90%+ occupancy
    const hiRoute = await prisma.tuyenDuong.findUniqueOrThrow({
      where: { maTuyenCode: 'HN-HP' },
      include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } },
    });
    routeMinPrice = Number(hiRoute.giaToiThieu);
    routeMaxPrice = Number(hiRoute.giaToiDa);

    for (let i = 0; i < 5; i++) {
      const dep = new Date(Date.now() - (i + 5) * 24 * 3600 * 1000);
      await prisma.chuyenXe.create({
        data: {
          maTuyen: hiRoute.maTuyen,
          maXe: bus.maXe,
          gioKhoiHanh: dep,
          gioDenDuKien: new Date(dep.getTime() + 3 * 3600 * 1000),
          giaVeCoBan: 150000,
          trangThai: 'HOAN_THANH',
        },
      });
    }
    const hiDep = new Date(Date.now() + 85 * 24 * 3600 * 1000);
    highDemandTrip = (
      await prisma.chuyenXe.create({
        data: {
          maTuyen: hiRoute.maTuyen,
          maXe: bus.maXe,
          gioKhoiHanh: hiDep,
          gioDenDuKien: new Date(hiDep.getTime() + 3 * 3600 * 1000),
          giaVeCoBan: initialPrice,
          trangThai: 'MO_BAN',
        },
      })
    ).maChuyen;

    // Fill 26/29 seats (~90% occupancy) with locked fare = existingLockedFare
    const s1 = hiRoute.tuyenTrams[0];
    const sLast = hiRoute.tuyenTrams[hiRoute.tuyenTrams.length - 1];
    const dv = await prisma.datVe.create({
      data: {
        maKhachHang: kh.maKhachHang,
        maChuyen: highDemandTrip,
        kenhBan: 'TRUC_TUYEN',
        tongTien: existingLockedFare * 26,
        trangThai: 'DA_THANH_TOAN',
        thoiHanThanhToan: new Date(),
      },
    });
    await prisma.chiTietDatVe.createMany({
      data: bus.ghes.slice(0, 26).map((g) => ({
        maDatVe: dv.maDatVe,
        maChuyen: highDemandTrip,
        maGhe: g.maGhe,
        giaVe: existingLockedFare,
        trangThai: 'DA_THANH_TOAN',
        maTramLen: s1.maTram,
        maTramXuong: sLast.maTram,
        thuTuLen: s1.thuTuDung,
        thuTuXuong: sLast.thuTuDung,
      })),
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns DU_LIEU_KHONG_DU_TIN_CAY and persists 0 DeXuatGia rows when route has < 5 completed trips', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/pricing/trips/${lowDataTrip}/suggest`)
      .set('Authorization', `Bearer ${lanhDaoToken}`)
      .expect(200);

    expect(res.body).toMatchObject({ status: 'DU_LIEU_KHONG_DU_TIN_CAY', persisted: false });
    expect(await prisma.deXuatGia.count({ where: { maChuyen: lowDataTrip } })).toBe(0);
  });

  it('clamps suggested price to [giaToiThieu, giaToiDa] and does not mutate ChuyenXe until LANH_DAO approves', async () => {
    const sug = await request(app.getHttpServer())
      .post(`/api/v1/pricing/trips/${highDemandTrip}/suggest`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .expect(201);

    expect(Number(sug.body.giaDeXuat)).toBeLessThanOrEqual(routeMaxPrice);
    expect(Number(sug.body.giaDeXuat)).toBeGreaterThanOrEqual(routeMinPrice);
    expect(Number((await prisma.chuyenXe.findUniqueOrThrow({ where: { maChuyen: highDemandTrip } })).giaVeCoBan)).toBe(
      initialPrice,
    );

    await request(app.getHttpServer())
      .post(`/api/v1/pricing/proposals/${sug.body.maDeXuat}/approve`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/pricing/proposals/${sug.body.maDeXuat}/approve`)
      .set('Authorization', `Bearer ${lanhDaoToken}`)
      .expect(200);

    expect(Number((await prisma.chuyenXe.findUniqueOrThrow({ where: { maChuyen: highDemandTrip } })).giaVeCoBan)).toBe(
      Number(sug.body.giaDeXuat),
    );
    expect(
      Number((await prisma.chiTietDatVe.findFirstOrThrow({ where: { maChuyen: highDemandTrip } })).giaVe),
    ).toBe(existingLockedFare);
  });
});
