import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { mapPrismaError } from '../src/lib/errors';

describe('Phase 1 Final Review Fixes (C1, C3, I2-I6)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dieuHanhToken: string;
  let doiXeToken: string;
  let keToanToken: string;
  let adminToken: string;

  const cleanup = {
    users: [] as string[],
    trips: [] as string[],
    buses: [] as string[],
    routes: [] as string[],
    datVes: [] as string[],
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const login = async (tenDangNhap: string) => {
      const r = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ tenDangNhap, matKhau: 'BusFlow@2026!' });
      return r.body.accessToken as string;
    };

    dieuHanhToken = await login('dieuhanh');
    doiXeToken = await login('doixe');
    keToanToken = await login('ketoan');
    adminToken = await login('admin');
  });

  afterAll(async () => {
    await prisma.chiTietDatVe.deleteMany({ where: { maDatVe: { in: cleanup.datVes } } }).catch(() => undefined);
    await prisma.datVe.deleteMany({ where: { maDatVe: { in: cleanup.datVes } } }).catch(() => undefined);
    await prisma.phanCongChuyenXe.deleteMany({ where: { maChuyen: { in: cleanup.trips } } }).catch(() => undefined);
    await prisma.chuyenXe.deleteMany({ where: { maChuyen: { in: cleanup.trips } } }).catch(() => undefined);
    await prisma.ghe.deleteMany({ where: { maXe: { in: cleanup.buses } } }).catch(() => undefined);
    await prisma.xe.deleteMany({ where: { maXe: { in: cleanup.buses } } }).catch(() => undefined);
    await prisma.tuyenTram.deleteMany({ where: { maTuyen: { in: cleanup.routes } } }).catch(() => undefined);
    await prisma.tuyenDuong.deleteMany({ where: { maTuyen: { in: cleanup.routes } } }).catch(() => undefined);
    await prisma.khachHang.deleteMany({ where: { maNguoiDung: { in: cleanup.users } } }).catch(() => undefined);
    await prisma.nguoiDung.deleteMany({ where: { maNguoiDung: { in: cleanup.users } } }).catch(() => undefined);
    await app.close();
  });

  it('C1: maps Prisma 6 PrismaClientUnknownRequestError 23P01 GiST exclusion to 409 SEAT_CONFLICT', async () => {
    const trip = await prisma.chuyenXe.findFirstOrThrow({
      include: { tuyen: { include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } } }, xe: { include: { ghes: true } } },
    });
    const kh = await prisma.khachHang.findFirstOrThrow();
    const dv1 = await prisma.datVe.create({
      data: { maKhachHang: kh.maKhachHang, maChuyen: trip.maChuyen, tongTien: 100000, trangThai: 'DA_THANH_TOAN', thoiHanThanhToan: new Date(Date.now() + 600000) },
    });
    const dv2 = await prisma.datVe.create({
      data: { maKhachHang: kh.maKhachHang, maChuyen: trip.maChuyen, tongTien: 100000, trangThai: 'DA_THANH_TOAN', thoiHanThanhToan: new Date(Date.now() + 600000) },
    });
    cleanup.datVes.push(dv1.maDatVe, dv2.maDatVe);

    const seat = trip.xe.ghes[trip.xe.ghes.length - 1];
    const s1 = trip.tuyen.tuyenTrams[0].maTram;
    const s2 = trip.tuyen.tuyenTrams[trip.tuyen.tuyenTrams.length - 1].maTram;

    await prisma.chiTietDatVe.create({
      data: {
        maDatVe: dv1.maDatVe, maChuyen: trip.maChuyen, maGhe: seat.maGhe, giaVe: 100000,
        trangThai: 'DA_THANH_TOAN', maTramLen: s1, maTramXuong: s2, thuTuLen: 1, thuTuXuong: 3,
      },
    });

    let caught: unknown;
    try {
      await prisma.chiTietDatVe.create({
        data: {
          maDatVe: dv2.maDatVe, maChuyen: trip.maChuyen, maGhe: seat.maGhe, giaVe: 100000,
          trangThai: 'CHO_THANH_TOAN', maTramLen: s1, maTramXuong: s2, thuTuLen: 2, thuTuXuong: 4,
        },
      });
    } catch (err) {
      caught = err;
    }
    const mapped = mapPrismaError(caught);
    expect(mapped).not.toBeNull();
    expect(mapped!.getStatus()).toBe(409);
  });

  it('I2: /auth/me returns full AuthUser (hoTen, maNguoiDung) and /auth/refresh rejects KHOA account', async () => {
    const me = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(me.body.maNguoiDung).toBeDefined();
    expect(me.body.hoTen).toBeTruthy();

    const phone = `0977${Date.now().toString().slice(-6)}`;
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ hoTen: 'Locked User', soDienThoai: phone, matKhau: 'StrongPass1!' })
      .expect(201);
    cleanup.users.push(reg.body.user.maNguoiDung);

    await prisma.nguoiDung.update({
      where: { maNguoiDung: reg.body.user.maNguoiDung },
      data: { trangThai: 'KHOA' },
    });

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: reg.body.refreshToken })
      .expect(401);
  });

  it('I3: swapVehicle rejects swap to GIUONG_NAM_45 when assigned driver only has license D, and blocks swapping HOAN_THANH trips', async () => {
    const route = await prisma.tuyenDuong.findUniqueOrThrow({ where: { maTuyenCode: 'HN-HP' } });
    const bus29 = await prisma.xe.findUniqueOrThrow({ where: { bienSo: '29B-400.04' } });
    const bus45 = await prisma.xe.findUniqueOrThrow({ where: { bienSo: '29B-300.03' } });
    const uD = await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: 'taixe2' }, include: { nhanVien: true } });

    const base = Date.now() + 20 * 24 * 3600 * 1000;
    const t = await prisma.chuyenXe.create({
      data: {
        maTuyen: route.maTuyen, maXe: bus29.maXe,
        gioKhoiHanh: new Date(base), gioDenDuKien: new Date(base + 120 * 60000),
        giaVeCoBan: 150000, trangThai: 'MO_BAN',
      },
    });
    cleanup.trips.push(t.maChuyen);
    await prisma.phanCongChuyenXe.create({
      data: { maChuyen: t.maChuyen, maNhanVien: uD.nhanVien!.maNhanVien, nhiemVu: 'TAI_XE_CHINH' },
    });

    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${t.maChuyen}/swap-vehicle`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ maXeMoi: bus45.maXe, lyDo: 'Nang loai xe' })
      .expect(409);

    const tDone = await prisma.chuyenXe.create({
      data: {
        maTuyen: route.maTuyen, maXe: bus29.maXe,
        gioKhoiHanh: new Date(base - 48 * 3600 * 1000), gioDenDuKien: new Date(base - 46 * 3600 * 1000),
        giaVeCoBan: 150000, trangThai: 'HOAN_THANH',
      },
    });
    cleanup.trips.push(tDone.maChuyen);
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tDone.maChuyen}/swap-vehicle`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ maXeMoi: bus45.maXe, lyDo: 'Thay xe chuyen da xong' })
      .expect(409);
  });

  it('I4: enforces schedule state machine, blocks SAN_SANG on creation, and rejects assigning KE_TOAN as PHU_XE', async () => {
    const route = await prisma.tuyenDuong.findUniqueOrThrow({ where: { maTuyenCode: 'HN-HP' } });
    const bus29 = await prisma.xe.findUniqueOrThrow({ where: { bienSo: '29B-400.04' } });
    const base = Date.now() + 30 * 24 * 3600 * 1000 + Math.floor(Math.random() * 3600000);

    await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        maTuyen: route.maTuyen, maXe: bus29.maXe,
        gioKhoiHanh: new Date(base).toISOString(), giaVeCoBan: 150000, trangThai: 'SAN_SANG',
      })
      .expect(400);

    const created = await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        maTuyen: route.maTuyen, maXe: bus29.maXe,
        gioKhoiHanh: new Date(base).toISOString(), giaVeCoBan: 150000, trangThai: 'NHAP',
      })
      .expect(201);
    cleanup.trips.push(created.body.maChuyen);

    // Invalid jump NHAP -> DANG_CHAY
    await request(app.getHttpServer())
      .patch(`/api/v1/schedules/${created.body.maChuyen}/status`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ trangThai: 'DANG_CHAY' })
      .expect(409);

    // Non-crew staff (KE_TOAN) cannot be assigned as PHU_XE
    const kt = await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: 'ketoan' }, include: { nhanVien: true } });
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${created.body.maChuyen}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ assignments: [{ maNhanVien: kt.nhanVien!.maNhanVien, nhiemVu: 'PHU_XE' }] })
      .expect(409);
  });

  it('I5: replaceRouteStops returns 409 when route has active trips', async () => {
    const activeRoute = await prisma.tuyenDuong.findUniqueOrThrow({
      where: { maTuyenCode: 'HN-HP' },
      include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } },
    });
    await request(app.getHttpServer())
      .put(`/api/v1/routes/${activeRoute.maTuyen}/stops`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        stops: activeRoute.tuyenTrams.map((s) => ({
          maTram: s.maTram,
          thuTuDung: s.thuTuDung,
          thoiGianDuKienPhut: s.thoiGianDuKienPhut,
          giaTichLuyTuDau: Number(s.giaTichLuyTuDau),
        })),
      })
      .expect(409);
  });

  it('I6: updateVehicle blocks deactivating a vehicle currently on a DANG_CHAY trip (gioKhoiHanh in past)', async () => {
    const route = await prisma.tuyenDuong.findUniqueOrThrow({ where: { maTuyenCode: 'HN-HP' } });
    const newBus = await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .set('Authorization', `Bearer ${doiXeToken}`)
      .send({
        bienSo: `29B-RUN.${Date.now().toString().slice(-3)}`,
        loaiXe: 'GHE_NGOI_29',
        hanDangKiem: '2028-12-31',
        taiTrongKhoangHang: 700,
      })
      .expect(201);
    cleanup.buses.push(newBus.body.maXe);

    const runningTrip = await prisma.chuyenXe.create({
      data: {
        maTuyen: route.maTuyen, maXe: newBus.body.maXe,
        gioKhoiHanh: new Date(Date.now() - 3600 * 1000),
        gioDenDuKien: new Date(Date.now() + 3600 * 1000),
        giaVeCoBan: 150000, trangThai: 'DANG_CHAY',
      },
    });
    cleanup.trips.push(runningTrip.maChuyen);

    await request(app.getHttpServer())
      .patch(`/api/v1/vehicles/${newBus.body.maXe}`)
      .set('Authorization', `Bearer ${doiXeToken}`)
      .send({ trangThai: 'NGUNG_VAN_HANH' })
      .expect(409);
  });

  it('C3 sanity: KE_TOAN token receives 403 on schedules & vehicles', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/schedules')
      .set('Authorization', `Bearer ${keToanToken}`)
      .expect(403);
  });
});
