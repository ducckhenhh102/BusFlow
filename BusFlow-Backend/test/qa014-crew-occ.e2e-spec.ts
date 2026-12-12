import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';

describe('QA-014 Crew Assignment Optimistic Concurrency Control', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let dieuHanhToken: string;

  let routeId: string;
  let bus36Id: string;
  let bus29Id: string;
  let driverA: string;
  let assistantB: string;
  let driverC: string;
  let keToanId: string;

  const createdTrips: string[] = [];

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
    bus36Id = (await prisma.xe.findUniqueOrThrow({ where: { bienSo: '29B-200.02' } })).maXe;
    bus29Id = (await prisma.xe.findUniqueOrThrow({ where: { bienSo: '29B-400.04' } })).maXe;
    driverA = (await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: 'taixe1' }, include: { nhanVien: true } })).nhanVien!.maNhanVien;
    assistantB = (await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: 'phuxe1' }, include: { nhanVien: true } })).nhanVien!.maNhanVien;
    driverC = (await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: 'taixe2' }, include: { nhanVien: true } })).nhanVien!.maNhanVien;
    keToanId = (await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: 'ketoan' }, include: { nhanVien: true } })).nhanVien!.maNhanVien;
  });

  afterAll(async () => {
    await prisma.phanCongChuyenXe.deleteMany({ where: { maChuyen: { in: createdTrips } } }).catch(() => undefined);
    await prisma.chuyenXe.deleteMany({ where: { maChuyen: { in: createdTrips } } }).catch(() => undefined);
    await app.close();
  });

  async function createTrip(offsetDays: number, maXe = bus29Id) {
    const day = new Date(Date.now() + offsetDays * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const res = await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        maTuyen: routeId,
        maXe,
        gioKhoiHanh: `${day}T08:00`,
        giaVeCoBan: 150000,
      })
      .expect(201);
    createdTrips.push(res.body.maChuyen);
    return res.body.maChuyen as string;
  }

  it('Scenario 1 & 3 & 4: rejects stale add (409), allows explicit delete at latest version, rejects stale delete (409)', async () => {
    const tripId = await createTrip(41);

    // Initial [A] -> crewVersion becomes 1
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ expectedVersion: 0, assignments: [{ maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' }] })
      .expect(201);

    // Dispatcher 1 loads v1 and saves [A, B] -> v2
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 1,
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: assistantB, nhiemVu: 'PHU_XE' },
        ],
      })
      .expect(201);

    // Scenario 1: Dispatcher 2 saves [A, C] with stale expectedVersion=1 -> 409 CREW_VERSION_CONFLICT
    const staleAdd = await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 1,
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: driverC, nhiemVu: 'TAI_XE_PHU' },
        ],
      })
      .expect(409);
    expect(staleAdd.body.code).toBe('CREW_VERSION_CONFLICT');

    // Add C at latest version 2 -> [A, B, C] (version 3)
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 2,
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: assistantB, nhiemVu: 'PHU_XE' },
          { maNhanVien: driverC, nhiemVu: 'TAI_XE_PHU' },
        ],
      })
      .expect(201);

    // Scenario 4: Stale delete using old draft (expectedVersion=2, trying to drop B) -> 409 preserving C
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 2,
        assignments: [{ maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' }],
      })
      .expect(409);

    // Scenario 3: Explicit delete B at latest version 3 -> [A, C] (version 4)
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 3,
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: driverC, nhiemVu: 'TAI_XE_PHU' },
        ],
      })
      .expect(201);

    const saved = await prisma.phanCongChuyenXe.findMany({ where: { maChuyen: tripId } });
    expect(saved.map((x) => x.maNhanVien).sort()).toEqual([driverA, driverC].sort());
    const trip = await prisma.chuyenXe.findUniqueOrThrow({ where: { maChuyen: tripId } });
    expect(trip.crewVersion).toBe(4);
  });

  it('Scenario 2: Promise.allSettled concurrent updates with same expectedVersion produce exactly 1 winner (201) and 1 conflict (409)', async () => {
    const tripId = await createTrip(42);
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ expectedVersion: 0, assignments: [{ maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' }] })
      .expect(201);

    const req1 = request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 1,
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: assistantB, nhiemVu: 'PHU_XE' },
        ],
      });
    const req2 = request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 1,
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: driverC, nhiemVu: 'TAI_XE_PHU' },
        ],
      });

    const results = await Promise.allSettled([req1, req2]);
    const statuses = results
      .map((r) => (r.status === 'fulfilled' ? r.value.status : 500))
      .sort();
    expect(statuses).toEqual([201, 409]);

    const trip = await prisma.chuyenXe.findUniqueOrThrow({ where: { maChuyen: tripId } });
    expect(trip.crewVersion).toBe(2);
    const audits = await prisma.nhatKyKiemToan.count({ where: { maDoiTuong: tripId, hanhDong: 'ASSIGN_CREW' } });
    expect(audits).toBe(2); // initial v0->v1 + 1 concurrent winner v1->v2
  });

  it('Scenario 5: validation failure rolls back without changing crewVersion, existing crew, or audit log', async () => {
    const tripId = await createTrip(43, bus36Id);
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ expectedVersion: 0, assignments: [{ maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' }] })
      .expect(201);

    const beforeAuditCount = await prisma.nhatKyKiemToan.count({ where: { maDoiTuong: tripId, hanhDong: 'ASSIGN_CREW' } });

    // Invalid chucVu (KE_TOAN as PHU_XE)
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 1,
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: keToanId, nhiemVu: 'PHU_XE' },
        ],
      })
      .expect(409);

    // Invalid license (driverC has D on GIUONG_NAM_36 which requires E)
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 1,
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: driverC, nhiemVu: 'TAI_XE_PHU' },
        ],
      })
      .expect(409);

    const trip = await prisma.chuyenXe.findUniqueOrThrow({ where: { maChuyen: tripId } });
    expect(trip.crewVersion).toBe(1);
    const saved = await prisma.phanCongChuyenXe.findMany({ where: { maChuyen: tripId } });
    expect(saved.map((x) => x.maNhanVien)).toEqual([driverA]);
    const afterAuditCount = await prisma.nhatKyKiemToan.count({ where: { maDoiTuong: tripId, hanhDong: 'ASSIGN_CREW' } });
    expect(afterAuditCount).toBe(beforeAuditCount);
  });
});
