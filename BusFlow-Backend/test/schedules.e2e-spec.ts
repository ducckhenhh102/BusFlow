import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';

describe('Schedules, Crew constraints & Vehicle swap', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dieuHanhToken: string;

  let routeId: string;
  let stop1Id: string;
  let stop3Id: string;
  let bus29Id: string;
  let bus36Id: string;
  let bus36BackupId: string;
  let bus45Id: string;
  let driverLicenseD: string;
  let driverLicenseE: string;
  let customerId: string;

  let sleeper45Trip: string;
  let priorDriverETrip: string;
  let tripWith3h59mGap: string;
  let bookedTrip: string;
  let unassignedTrip: string;
  const createdIds = { trips: [] as string[], buses: [] as string[], datVes: [] as string[] };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ tenDangNhap: 'dieuhanh', matKhau: 'BusFlow@2026!' });
    dieuHanhToken = loginRes.body.accessToken;

    const route = await prisma.tuyenDuong.findUniqueOrThrow({
      where: { maTuyenCode: 'HN-HP' },
      include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } },
    });
    routeId = route.maTuyen;
    stop1Id = route.tuyenTrams[0].maTram;
    stop3Id = route.tuyenTrams[route.tuyenTrams.length - 1].maTram;

    bus29Id = (await prisma.xe.findUniqueOrThrow({ where: { bienSo: '29B-400.04' } })).maXe;
    bus36Id = (await prisma.xe.findUniqueOrThrow({ where: { bienSo: '29B-200.02' } })).maXe;
    bus45Id = (await prisma.xe.findUniqueOrThrow({ where: { bienSo: '29B-300.03' } })).maXe;

    // Create backup 36-sleeper bus via API so it has matching A1..A18, B1..B18 seats
    const backupRes = await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        bienSo: `29B-SWP.${Date.now().toString().slice(-3)}`,
        loaiXe: 'GIUONG_NAM_36',
        hanDangKiem: '2028-12-31',
        taiTrongKhoangHang: 1200,
      });
    bus36BackupId = backupRes.body.maXe;
    createdIds.buses.push(bus36BackupId);

    const uD = await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: 'taixe2' }, include: { nhanVien: true } });
    const uE = await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: 'taixe1' }, include: { nhanVien: true } });
    driverLicenseD = uD.nhanVien!.maNhanVien;
    driverLicenseE = uE.nhanVien!.maNhanVien;

    const kh = await prisma.khachHang.findFirstOrThrow();
    customerId = kh.maKhachHang;

    const base = Date.now() + 10 * 24 * 3600 * 1000;

    const t45 = await prisma.chuyenXe.create({
      data: {
        maTuyen: routeId,
        maXe: bus45Id,
        gioKhoiHanh: new Date(base),
        gioDenDuKien: new Date(base + 120 * 60000),
        giaVeCoBan: 150000,
        trangThai: 'MO_BAN',
      },
    });
    sleeper45Trip = t45.maChuyen;
    createdIds.trips.push(sleeper45Trip);

    const tPrior = await prisma.chuyenXe.create({
      data: {
        maTuyen: routeId,
        maXe: bus36Id,
        gioKhoiHanh: new Date(base + 24 * 3600 * 1000),
        gioDenDuKien: new Date(base + 24 * 3600 * 1000 + 120 * 60000),
        giaVeCoBan: 150000,
        trangThai: 'MO_BAN',
      },
    });
    priorDriverETrip = tPrior.maChuyen;
    createdIds.trips.push(priorDriverETrip);
    await prisma.phanCongChuyenXe.create({
      data: { maChuyen: priorDriverETrip, maNhanVien: driverLicenseE, nhiemVu: 'TAI_XE_CHINH' },
    });

    // Starts 3h59m after tPrior ends -> violates 4h rest gap
    const tGap = await prisma.chuyenXe.create({
      data: {
        maTuyen: routeId,
        maXe: bus45Id,
        gioKhoiHanh: new Date(tPrior.gioDenDuKien.getTime() + 239 * 60000),
        gioDenDuKien: new Date(tPrior.gioDenDuKien.getTime() + 359 * 60000),
        giaVeCoBan: 150000,
        trangThai: 'MO_BAN',
      },
    });
    tripWith3h59mGap = tGap.maChuyen;
    createdIds.trips.push(tripWith3h59mGap);

    const tBooked = await prisma.chuyenXe.create({
      data: {
        maTuyen: routeId,
        maXe: bus36Id,
        gioKhoiHanh: new Date(base + 48 * 3600 * 1000),
        gioDenDuKien: new Date(base + 48 * 3600 * 1000 + 120 * 60000),
        giaVeCoBan: 150000,
        trangThai: 'MO_BAN',
      },
    });
    bookedTrip = tBooked.maChuyen;
    createdIds.trips.push(bookedTrip);

    const seatA1 = await prisma.ghe.findFirstOrThrow({ where: { maXe: bus36Id, soGhe: 'A1' } });
    const dv = await prisma.datVe.create({
      data: {
        maKhachHang: customerId,
        maChuyen: bookedTrip,
        tongTien: 150000,
        trangThai: 'DA_THANH_TOAN',
        thoiHanThanhToan: new Date(Date.now() + 600000),
      },
    });
    createdIds.datVes.push(dv.maDatVe);
    await prisma.chiTietDatVe.create({
      data: {
        maDatVe: dv.maDatVe,
        maChuyen: bookedTrip,
        maGhe: seatA1.maGhe,
        giaVe: 150000,
        trangThai: 'DA_THANH_TOAN',
        maTramLen: stop1Id,
        maTramXuong: stop3Id,
        thuTuLen: 1,
        thuTuXuong: 3,
      },
    });

    const tUnassigned = await prisma.chuyenXe.create({
      data: {
        maTuyen: routeId,
        maXe: bus29Id,
        gioKhoiHanh: new Date(base + 72 * 3600 * 1000),
        gioDenDuKien: new Date(base + 72 * 3600 * 1000 + 120 * 60000),
        giaVeCoBan: 150000,
        trangThai: 'MO_BAN',
      },
    });
    unassignedTrip = tUnassigned.maChuyen;
    createdIds.trips.push(unassignedTrip);
  });

  afterAll(async () => {
    await prisma.chiTietDatVe.deleteMany({ where: { maDatVe: { in: createdIds.datVes } } }).catch(() => undefined);
    await prisma.datVe.deleteMany({ where: { maDatVe: { in: createdIds.datVes } } }).catch(() => undefined);
    await prisma.phanCongChuyenXe.deleteMany({ where: { maChuyen: { in: createdIds.trips } } }).catch(() => undefined);
    await prisma.chuyenXe.deleteMany({ where: { maChuyen: { in: createdIds.trips } } }).catch(() => undefined);
    await prisma.ghe.deleteMany({ where: { maXe: { in: createdIds.buses } } }).catch(() => undefined);
    await prisma.xe.deleteMany({ where: { maXe: { in: createdIds.buses } } }).catch(() => undefined);
    await app.close();
  });

  it('rejects assigning driver with license D to GIUONG_NAM_45 (requires E) with 409', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${sleeper45Trip}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ assignments: [{ maNhanVien: driverLicenseD, nhiemVu: 'TAI_XE_CHINH' }] })
      .expect(409);
  });

  it('rejects assigning driver with < 4h rest gap between trips', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripWith3h59mGap}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ assignments: [{ maNhanVien: driverLicenseE, nhiemVu: 'TAI_XE_CHINH' }] })
      .expect(409);
  });

  it('rejects vehicle swap to incompatible LoaiXe when active bookings exist, and remaps MaGhe atomically for matching LoaiXe', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${bookedTrip}/swap-vehicle`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ maXeMoi: bus29Id, lyDo: 'Su co ky thuat' })
      .expect(409);

    const res = await request(app.getHttpServer())
      .post(`/api/v1/schedules/${bookedTrip}/swap-vehicle`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ maXeMoi: bus36BackupId, lyDo: 'Thay xe du phong cung loai' })
      .expect(200);

    expect(res.body.remappedSeats).toBeGreaterThanOrEqual(1);
    const updatedDetail = await prisma.chiTietDatVe.findFirstOrThrow({
      where: { maChuyen: bookedTrip },
      include: { ghe: true },
    });
    expect(updatedDetail.ghe.maXe).toBe(bus36BackupId);
    expect(updatedDetail.ghe.soGhe).toBe('A1');
  });

  it('blocks transition MO_BAN -> SAN_SANG without at least 1 TAI_XE_CHINH assigned', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/schedules/${unassignedTrip}/status`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ trangThai: 'SAN_SANG' })
      .expect(409);
  });
});
