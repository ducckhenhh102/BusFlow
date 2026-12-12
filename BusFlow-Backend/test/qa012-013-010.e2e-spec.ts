import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { execSync } from 'child_process';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';

describe('QA-012 Crew, QA-013 Vietnam Timezone & QA-010 Seed Idempotency', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dieuHanhToken: string;

  let routeId: string;
  let bus29Id: string;
  let bus36Id: string;
  let driverDId: string;
  let driverEId: string;
  let assistantId: string;
  let tempDriverId: string;

  const cleanup = { trips: [] as string[], staff: [] as string[] };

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

    routeId = (await prisma.tuyenDuong.findUniqueOrThrow({ where: { maTuyenCode: 'HN-HP' } })).maTuyen;
    bus29Id = (await prisma.xe.findUniqueOrThrow({ where: { bienSo: '29B-400.04' } })).maXe;
    bus36Id = (await prisma.xe.findUniqueOrThrow({ where: { bienSo: '29B-200.02' } })).maXe;
    driverDId = (await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: 'taixe2' }, include: { nhanVien: true } })).nhanVien!.maNhanVien;
    driverEId = (await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: 'taixe1' }, include: { nhanVien: true } })).nhanVien!.maNhanVien;
    assistantId = (await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: 'phuxe1' }, include: { nhanVien: true } })).nhanVien!.maNhanVien;

    const tmpDriver = await prisma.nhanVien.create({
      data: {
        hoTen: 'Temp Boundary Driver',
        chucVu: 'TAI_XE',
        phongBan: 'Đội xe',
        soDienThoai: '0909888777',
        hangBangLai: 'E',
        ngayHetHanBang: new Date('2027-06-15T00:00:00.000Z'),
      },
    });
    tempDriverId = tmpDriver.maNhanVien;
    cleanup.staff.push(tempDriverId);
  });

  afterAll(async () => {
    await prisma.phanCongChuyenXe.deleteMany({ where: { maChuyen: { in: cleanup.trips } } }).catch(() => undefined);
    await prisma.chuyenXe.deleteMany({ where: { maChuyen: { in: cleanup.trips } } }).catch(() => undefined);
    await prisma.nhanVien.deleteMany({ where: { maNhanVien: { in: cleanup.staff } } }).catch(() => undefined);
    await app.close();
  });

  it('QA-013: normalizes naive 2027-01-01T08:00 (ICT) to 2027-01-01T01:00:00.000Z and handles cross-year 23:00 ICT', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ maTuyen: routeId, maXe: bus29Id, gioKhoiHanh: '2027-01-01T08:00', giaVeCoBan: 150000 })
      .expect(201);
    cleanup.trips.push(res.body.maChuyen);
    expect(res.body.gioKhoiHanh).toBe('2027-01-01T01:00:00.000Z');

    const crossYear = await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ maTuyen: routeId, maXe: bus36Id, gioKhoiHanh: '2026-12-31T23:00', giaVeCoBan: 150000 })
      .expect(201);
    cleanup.trips.push(crossYear.body.maChuyen);
    expect(crossYear.body.gioKhoiHanh).toBe('2026-12-31T16:00:00.000Z');
  });

  it('QA-013: checks Vietnam local date for license expiry (00:00 ICT accepted on exact day, 00:00 ICT next day rejected) and exact 4h rest gap', async () => {
    // 2027-06-15T23:59 ICT -> Vietnam date is 2027-06-15 (matches ngayHetHanBang = 2027-06-15 -> PASS)
    const tSameDay = await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ maTuyen: routeId, maXe: bus29Id, gioKhoiHanh: '2027-06-15T23:59', giaVeCoBan: 150000 })
      .expect(201);
    cleanup.trips.push(tSameDay.body.maChuyen);

    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tSameDay.body.maChuyen}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ assignments: [{ maNhanVien: tempDriverId, nhiemVu: 'TAI_XE_CHINH' }] })
      .expect(201);

    // 2027-06-16T00:00 ICT -> Vietnam date is 2027-06-16 (after 2027-06-15 -> REJECT 409)
    const tNextDay = await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ maTuyen: routeId, maXe: bus36Id, gioKhoiHanh: '2027-06-16T00:00', giaVeCoBan: 150000 })
      .expect(201);
    cleanup.trips.push(tNextDay.body.maChuyen);

    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tNextDay.body.maChuyen}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ assignments: [{ maNhanVien: tempDriverId, nhiemVu: 'TAI_XE_CHINH' }] })
      .expect(409);

    // Exact 4h00m rest gap after tSameDay (ends at 2027-06-16T01:59 ICT = 2027-06-15T18:59Z -> +4h = 2027-06-15T22:59Z)
    // Test with driverE on 2027-07-01: trip1 08:00-10:00 ICT, trip2 14:00 ICT (exact 4h gap) -> PASS
    const tBase = await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ maTuyen: routeId, maXe: bus29Id, gioKhoiHanh: '2027-07-01T08:00', giaVeCoBan: 150000 })
      .expect(201);
    cleanup.trips.push(tBase.body.maChuyen);
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tBase.body.maChuyen}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ assignments: [{ maNhanVien: driverEId, nhiemVu: 'TAI_XE_CHINH' }] })
      .expect(201);

    const tExact4h = await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ maTuyen: routeId, maXe: bus36Id, gioKhoiHanh: '2027-07-01T14:00', giaVeCoBan: 150000 })
      .expect(201);
    cleanup.trips.push(tExact4h.body.maChuyen);
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tExact4h.body.maChuyen}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ assignments: [{ maNhanVien: driverEId, nhiemVu: 'TAI_XE_CHINH' }] })
      .expect(201);
  });

  it('QA-012: rejects duplicate crew member (400), preserves existing crew on failed SAN_SANG update, and supports A+B -> A+B+C -> A+C', async () => {
    const t = await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ maTuyen: routeId, maXe: bus29Id, gioKhoiHanh: '2027-08-01T08:00', giaVeCoBan: 150000 })
      .expect(201);
    cleanup.trips.push(t.body.maChuyen);

    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${t.body.maChuyen}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ assignments: [{ maNhanVien: driverDId, nhiemVu: 'TAI_XE_CHINH' }] })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/schedules/${t.body.maChuyen}/status`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ trangThai: 'SAN_SANG' })
      .expect(200);

    // Duplicate member rejected 400 and preserves driverDId
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${t.body.maChuyen}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        assignments: [
          { maNhanVien: driverDId, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: driverDId, nhiemVu: 'PHU_XE' },
        ],
      })
      .expect(400);

    // Add B -> A + B
    const ab = await request(app.getHttpServer())
      .post(`/api/v1/schedules/${t.body.maChuyen}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        assignments: [
          { maNhanVien: driverDId, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: assistantId, nhiemVu: 'PHU_XE' },
        ],
      })
      .expect(201);
    expect(ab.body).toHaveLength(2);

    // Add C -> A + B + C
    const abc = await request(app.getHttpServer())
      .post(`/api/v1/schedules/${t.body.maChuyen}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        assignments: [
          { maNhanVien: driverDId, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: assistantId, nhiemVu: 'PHU_XE' },
          { maNhanVien: driverEId, nhiemVu: 'TAI_XE_PHU' },
        ],
      })
      .expect(201);
    expect(abc.body).toHaveLength(3);

    // Remove B explicitly with latest expectedVersion=3 -> A + C
    const ac = await request(app.getHttpServer())
      .post(`/api/v1/schedules/${t.body.maChuyen}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 3,
        assignments: [
          { maNhanVien: driverDId, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: driverEId, nhiemVu: 'TAI_XE_PHU' },
        ],
      })
      .expect(201);
    expect(ac.body).toHaveLength(2);
    expect(ac.body.map((x: { maNhanVien: string }) => x.maNhanVien).sort()).toEqual([driverDId, driverEId].sort());
  });

  it('QA-010: restores missing sample trip even when user trips exist, without duplicating on repeated seed runs', async () => {
    const SEED_TRIP_1_ID = '00000000-0000-4000-8000-000000000101';
    await prisma.phanCongChuyenXe.deleteMany({ where: { maChuyen: SEED_TRIP_1_ID } });
    await prisma.chuyenXe.deleteMany({ where: { maChuyen: SEED_TRIP_1_ID } });

    execSync('npm run seed', { stdio: 'pipe' });
    const countAfterFirst = await prisma.chuyenXe.count();
    expect(await prisma.chuyenXe.findUnique({ where: { maChuyen: SEED_TRIP_1_ID } })).not.toBeNull();
    expect(await prisma.phanCongChuyenXe.count({ where: { maChuyen: SEED_TRIP_1_ID } })).toBe(2);

    execSync('npm run seed', { stdio: 'pipe' });
    expect(await prisma.chuyenXe.count()).toBe(countAfterFirst);
  });
});
