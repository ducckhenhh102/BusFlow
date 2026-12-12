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

  it('QA-014B Test 1 & 5 & 6: versioned explicit role change succeeds; legacy stale role overwrite & mixed conflict return 409 without partial write', async () => {
    const tripId = await createTrip(44, bus29Id);
    // Initial: A=TAI_XE_CHINH, C=TAI_XE_PHU (v0 -> v1)
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 0,
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: driverC, nhiemVu: 'TAI_XE_PHU' },
        ],
      })
      .expect(201);

    // Test 6: Versioned explicit role swap: A=TAI_XE_PHU, C=TAI_XE_CHINH (v1 -> v2)
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 1,
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_PHU' },
          { maNhanVien: driverC, nhiemVu: 'TAI_XE_CHINH' },
        ],
      })
      .expect(201);

    const beforeAuditCount = await prisma.nhatKyKiemToan.count({ where: { maDoiTuong: tripId, hanhDong: 'ASSIGN_CREW' } });

    // Test 1 & 5: Legacy stale request (no expectedVersion) with old roles for A, C + new valid member B -> 409, no partial write
    const legacyRes = await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: driverC, nhiemVu: 'TAI_XE_PHU' },
          { maNhanVien: assistantB, nhiemVu: 'PHU_XE' },
        ],
      })
      .expect(409);
    expect(legacyRes.body.code).toBe('CREW_VERSION_CONFLICT');

    const saved = await prisma.phanCongChuyenXe.findMany({ where: { maChuyen: tripId } });
    expect(saved.find((x) => x.maNhanVien === driverA)?.nhiemVu).toBe('TAI_XE_PHU');
    expect(saved.find((x) => x.maNhanVien === driverC)?.nhiemVu).toBe('TAI_XE_CHINH');
    expect(saved.find((x) => x.maNhanVien === assistantB)).toBeUndefined();

    const trip = await prisma.chuyenXe.findUniqueOrThrow({ where: { maChuyen: tripId } });
    expect(trip.crewVersion).toBe(2);
    const afterAuditCount = await prisma.nhatKyKiemToan.count({ where: { maDoiTuong: tripId, hanhDong: 'ASSIGN_CREW' } });
    expect(afterAuditCount).toBe(beforeAuditCount);
  });

  it('QA-014B Test 2, 3, 4: legacy safe append, legacy partial append, and legacy duplicate member (400)', async () => {
    const tripId = await createTrip(45, bus29Id);
    // Initial: A (v0 -> v1)
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ expectedVersion: 0, assignments: [{ maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' }] })
      .expect(201);

    // Test 2: Legacy safe append A + B
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: assistantB, nhiemVu: 'PHU_XE' },
        ],
      })
      .expect(201);

    // Test 3: Legacy partial append [C] -> preserves A + B, adds C
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        assignments: [{ maNhanVien: driverC, nhiemVu: 'TAI_XE_PHU' }],
      })
      .expect(201);

    const saved = await prisma.phanCongChuyenXe.findMany({ where: { maChuyen: tripId } });
    expect(saved.map((x) => x.maNhanVien).sort()).toEqual([driverA, assistantB, driverC].sort());

    // Test 4: Legacy duplicate member -> 400 DUPLICATE_CREW_MEMBER
    const dupRes = await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_PHU' },
        ],
      })
      .expect(400);
    expect(dupRes.body.code).toBe('DUPLICATE_CREW_MEMBER');
  });

  it('QA-014B Test 11: concurrent legacy stale update and versioned role swap never overwrite newer duties', async () => {
    const tripId = await createTrip(46, bus29Id);
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 0,
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: driverC, nhiemVu: 'TAI_XE_PHU' },
        ],
      })
      .expect(201);

    const versionedSwap = request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        expectedVersion: 1,
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_PHU' },
          { maNhanVien: driverC, nhiemVu: 'TAI_XE_CHINH' },
        ],
      });

    const legacyStale = request(app.getHttpServer())
      .post(`/api/v1/schedules/${tripId}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        assignments: [
          { maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' },
          { maNhanVien: driverC, nhiemVu: 'TAI_XE_PHU' },
          { maNhanVien: assistantB, nhiemVu: 'PHU_XE' },
        ],
      });

    const [swapRes, legacyRes] = await Promise.all([versionedSwap, legacyStale]);
    // Regardless of commit order:
    // - If versionedSwap committed first (201), legacyStale MUST fail with 409 and newer duties (A=TAI_XE_PHU, C=TAI_XE_CHINH) remain intact.
    // - If legacyStale committed first (201, bumping version to 2), versionedSwap MUST fail with 409 (stale expectedVersion=1).
    expect([swapRes.status, legacyRes.status].sort()).toEqual([201, 409]);

    const saved = await prisma.phanCongChuyenXe.findMany({ where: { maChuyen: tripId } });
    if (swapRes.status === 201) {
      expect(saved.find((x) => x.maNhanVien === driverA)?.nhiemVu).toBe('TAI_XE_PHU');
      expect(saved.find((x) => x.maNhanVien === driverC)?.nhiemVu).toBe('TAI_XE_CHINH');
      expect(saved.find((x) => x.maNhanVien === assistantB)).toBeUndefined();
    } else {
      expect(saved.find((x) => x.maNhanVien === assistantB)?.nhiemVu).toBe('PHU_XE');
    }
  });

  it('QA-014B Test 12: rejects invalid expectedVersion values (null, -1, 1.5, string, int32 overflow) with 400 and never falls back to legacy', async () => {
    const tripId = await createTrip(47, bus29Id);
    const invalidVersions: unknown[] = [null, -1, 1.5, 'abc', 2147483648];
    for (const badVersion of invalidVersions) {
      await request(app.getHttpServer())
        .post(`/api/v1/schedules/${tripId}/assignments`)
        .set('Authorization', `Bearer ${dieuHanhToken}`)
        .send({
          expectedVersion: badVersion,
          assignments: [{ maNhanVien: driverA, nhiemVu: 'TAI_XE_CHINH' }],
        })
        .expect(400);
    }
    const saved = await prisma.phanCongChuyenXe.findMany({ where: { maChuyen: tripId } });
    expect(saved).toHaveLength(0);
    const trip = await prisma.chuyenXe.findUniqueOrThrow({ where: { maChuyen: tripId } });
    expect(trip.crewVersion).toBe(0);
  });
});
