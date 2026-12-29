import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { RedisService } from '../src/config/redis';
import { MockSandboxPaymentAdapter } from '../src/modules/payments/mock-sandbox.adapter';
import { RefundResult } from '../src/modules/payments/payment-gateway.adapter';

describe('QA-032: Refund Crash Recovery, Lease/Fencing & Budget Guard', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adapter: MockSandboxPaymentAdapter;
  let passengerToken: string;
  let keToanToken: string;

  let maChuyen: string;
  let s1: string;
  let s2: string;
  let seats: string[];
  const createdBookings: string[] = [];

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);
    adapter = app.get(MockSandboxPaymentAdapter);

    const login = async (tenDangNhap: string) => {
      const r = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ tenDangNhap, matKhau: 'BusFlow@2026!' });
      return r.body.accessToken as string;
    };
    passengerToken = await login('0912345678');
    keToanToken = await login('ketoan');

    const route = await prisma.tuyenDuong.findUniqueOrThrow({
      where: { maTuyenCode: 'HN-HP' },
      include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } },
    });
    const bus = await prisma.xe.findUniqueOrThrow({
      where: { bienSo: '29B-400.04' },
      include: { ghes: { orderBy: { soGhe: 'asc' } } },
    });
    const dep = new Date(Date.now() + 115 * 24 * 3600 * 1000);
    const trip = await prisma.chuyenXe.create({
      data: {
        maTuyen: route.maTuyen,
        maXe: bus.maXe,
        gioKhoiHanh: dep,
        gioDenDuKien: new Date(dep.getTime() + 3 * 3600 * 1000),
        giaVeCoBan: 200000,
        trangThai: 'MO_BAN',
      },
    });
    maChuyen = trip.maChuyen;
    s1 = route.tuyenTrams[0].maTram;
    s2 = route.tuyenTrams[1].maTram;
    seats = bus.ghes.map((g) => g.maGhe);
  });

  afterAll(async () => {
    const redis = app.get(RedisService).getClient();
    const keys = await redis.keys(`seat_lock:${maChuyen}:*`);
    if (keys.length > 0) await redis.del(...keys);
    if (createdBookings.length > 0) {
      await prisma.hoanTien.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.yeuCauDoiHuy.deleteMany({ where: { ve: { chiTiet: { maDatVe: { in: createdBookings } } } } }).catch(() => undefined);
      await prisma.lichSuDiemThuong.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.veXe.deleteMany({ where: { chiTiet: { maDatVe: { in: createdBookings } } } }).catch(() => undefined);
      await prisma.hoaDon.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.thanhToan.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.chiTietDatVe.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.datVe.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
    }
    await prisma.chuyenXe.delete({ where: { maChuyen } }).catch(() => undefined);
    await app.close();
  });

  async function createSurplusDoiSoatOrder(seatIdx: number) {
    const hold = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen, maTramLen: s1, maTramXuong: s2, maGheList: [seats[seatIdx]] })
      .expect(201);
    createdBookings.push(hold.body.maDatVe);

    const p1 = { maDatVe: hold.body.maDatVe, maGiaoDich: `QA32-P1-${randomUUID()}`, soTien: hold.body.tongTien, trangThai: 'THANH_CONG' };
    const p2 = { maDatVe: hold.body.maDatVe, maGiaoDich: `QA32-P2-${randomUUID()}`, soTien: hold.body.tongTien, trangThai: 'THANH_CONG' };

    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/SANDBOX')
      .set('x-busflow-signature', adapter.signPayload(p1))
      .send(p1)
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/SANDBOX')
      .set('x-busflow-signature', adapter.signPayload(p2))
      .send(p2)
      .expect(200);

    const doiSoatPay = await prisma.thanhToan.findFirstOrThrow({
      where: { maDatVe: hold.body.maDatVe, trangThai: 'DOI_SOAT' },
    });
    return {
      maDatVe: hold.body.maDatVe as string,
      maThanhToan: doiSoatPay.maThanhToan,
      soTien: Number(doiSoatPay.soTien),
    };
  }

  it('rejects retryRefund with 409 while CHO_HOAN lease is fresh and active', async () => {
    const order = await createSurplusDoiSoatOrder(0);
    const now = new Date();
    const row = await prisma.hoanTien.create({
      data: {
        maDatVe: order.maDatVe,
        maThanhToan: order.maThanhToan,
        loaiHoan: 'DOI_SOAT_DEN_MUON',
        maYeuCauHoan: `doi-soat:${order.maThanhToan}`,
        soTien: order.soTien,
        trangThai: 'CHO_HOAN',
        lyDoLoi: null,
        processingStartedAt: now,
        leaseExpiresAt: new Date(now.getTime() + 300_000),
        claimVersion: 1,
      },
    });

    const inquirySpy = jest.spyOn(adapter, 'inquireRefundStatus');
    const refundSpy = jest.spyOn(adapter, 'requestRefund');
    try {
      await request(app.getHttpServer())
        .post(`/api/v1/after-sales/refunds/${row.maHoanTien}/retry`)
        .set('Authorization', `Bearer ${keToanToken}`)
        .expect(409);

      expect(inquirySpy).not.toHaveBeenCalled();
      expect(refundSpy).not.toHaveBeenCalled();
    } finally {
      inquirySpy.mockRestore();
      refundSpy.mockRestore();
    }
  });

  it('recovers crashed CHO_HOAN (lyDoLoi=NULL, expired lease) when gateway succeeded without duplicate requestRefund', async () => {
    const order = await createSurplusDoiSoatOrder(1);
    const key = `doi-soat:${order.maThanhToan}`;
    const past = new Date(Date.now() - 600_000);
    const row = await prisma.hoanTien.create({
      data: {
        maDatVe: order.maDatVe,
        maThanhToan: order.maThanhToan,
        loaiHoan: 'DOI_SOAT_DEN_MUON',
        maYeuCauHoan: key,
        soTien: order.soTien,
        trangThai: 'CHO_HOAN',
        lyDoLoi: null,
        processingStartedAt: past,
        leaseExpiresAt: new Date(Date.now() - 60_000),
        claimVersion: 1,
      },
    });

    adapter.recordExternalRefundForTest(key, {
      maGiaoDichHoan: `RF-CRASH-OK-${randomUUID().slice(0, 8)}`,
      status: 'THANH_CONG',
    });

    const refundSpy = jest.spyOn(adapter, 'requestRefund');
    try {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/after-sales/refunds/${row.maHoanTien}/retry`)
        .set('Authorization', `Bearer ${keToanToken}`)
        .expect(201);

      expect(res.body.trangThai).toBe('THANH_CONG');
      expect(res.body.lyDoLoi).toBeNull();
      expect(res.body.claimVersion).toBe(2);
      expect(res.body.retryCount).toBe(1);
      expect(refundSpy).not.toHaveBeenCalled();

      // Re-calling retryRefund on THANH_CONG is idempotent and never downgrades
      const res2 = await request(app.getHttpServer())
        .post(`/api/v1/after-sales/refunds/${row.maHoanTien}/retry`)
        .set('Authorization', `Bearer ${keToanToken}`)
        .expect(201);
      expect(res2.body.trangThai).toBe('THANH_CONG');
      expect(refundSpy).not.toHaveBeenCalled();
    } finally {
      refundSpy.mockRestore();
    }
  });

  it('handles stale CHO_HOAN inquiry outcomes: gateway pending, unknown/not-found, inquiry timeout, and confirmed failure -> safe retry', async () => {
    const order = await createSurplusDoiSoatOrder(2);
    const key = `doi-soat:${order.maThanhToan}`;
    const past = new Date(Date.now() - 600_000);
    const row = await prisma.hoanTien.create({
      data: {
        maDatVe: order.maDatVe,
        maThanhToan: order.maThanhToan,
        loaiHoan: 'DOI_SOAT_DEN_MUON',
        maYeuCauHoan: key,
        soTien: order.soTien,
        trangThai: 'CHO_HOAN',
        lyDoLoi: null,
        processingStartedAt: past,
        leaseExpiresAt: new Date(Date.now() - 60_000),
        claimVersion: 1,
      },
    });

    const refundSpy = jest.spyOn(adapter, 'requestRefund');

    // 1) Gateway says still processing (CHO_HOAN)
    const inqPending = jest
      .spyOn(adapter, 'inquireRefundStatus')
      .mockResolvedValueOnce({ maGiaoDichHoan: 'RF-PEND', status: 'CHO_HOAN' });
    await request(app.getHttpServer())
      .post(`/api/v1/after-sales/refunds/${row.maHoanTien}/retry`)
      .set('Authorization', `Bearer ${keToanToken}`)
      .expect(409);
    inqPending.mockRestore();
    let cur = await prisma.hoanTien.findUniqueOrThrow({ where: { maHoanTien: row.maHoanTien } });
    expect(cur.trangThai).toBe('CHO_HOAN');
    expect(cur.lyDoLoi).toContain('GATEWAY_PROCESSING');
    expect(cur.lastInquiryAt).not.toBeNull();
    expect(refundSpy).not.toHaveBeenCalled();

    // 2) Gateway returns null (NOT_FOUND / unknown) -> manual reconciliation required, NO 2nd refund
    const inqUnknown = jest.spyOn(adapter, 'inquireRefundStatus').mockResolvedValueOnce(null);
    await request(app.getHttpServer())
      .post(`/api/v1/after-sales/refunds/${row.maHoanTien}/retry`)
      .set('Authorization', `Bearer ${keToanToken}`)
      .expect(409);
    inqUnknown.mockRestore();
    cur = await prisma.hoanTien.findUniqueOrThrow({ where: { maHoanTien: row.maHoanTien } });
    expect(cur.trangThai).toBe('CHO_HOAN');
    expect(cur.lyDoLoi).toContain('MANUAL_RECONCILIATION_REQUIRED');
    expect(refundSpy).not.toHaveBeenCalled();

    // 3) Inquiry itself times out -> 503, keeps CHO_HOAN + TIMEOUT_OR_UNKNOWN
    const inqTimeout = jest
      .spyOn(adapter, 'inquireRefundStatus')
      .mockRejectedValueOnce(new Error('ETIMEDOUT inquiry'));
    await request(app.getHttpServer())
      .post(`/api/v1/after-sales/refunds/${row.maHoanTien}/retry`)
      .set('Authorization', `Bearer ${keToanToken}`)
      .expect(503);
    inqTimeout.mockRestore();
    cur = await prisma.hoanTien.findUniqueOrThrow({ where: { maHoanTien: row.maHoanTien } });
    expect(cur.trangThai).toBe('CHO_HOAN');
    expect(cur.lyDoLoi).toContain('TIMEOUT_OR_UNKNOWN');
    expect(refundSpy).not.toHaveBeenCalled();

    // 4) Gateway definitively confirms LOI -> transitions to LOI, then retryRefund reuses EXACT idempotencyKey
    const inqFailed = jest
      .spyOn(adapter, 'inquireRefundStatus')
      .mockResolvedValueOnce({ maGiaoDichHoan: '', status: 'LOI' });
    const confirmedFailRes = await request(app.getHttpServer())
      .post(`/api/v1/after-sales/refunds/${row.maHoanTien}/retry`)
      .set('Authorization', `Bearer ${keToanToken}`)
      .expect(201);
    inqFailed.mockRestore();
    expect(confirmedFailRes.body.trangThai).toBe('LOI');
    expect(refundSpy).not.toHaveBeenCalled();

    const retryOkRes = await request(app.getHttpServer())
      .post(`/api/v1/after-sales/refunds/${row.maHoanTien}/retry`)
      .set('Authorization', `Bearer ${keToanToken}`)
      .expect(201);
    expect(retryOkRes.body.trangThai).toBe('THANH_CONG');
    expect(refundSpy).toHaveBeenCalledTimes(1);
    expect(refundSpy).toHaveBeenCalledWith(expect.objectContaining({ idempotencyKey: key }));
    refundSpy.mockRestore();
  });

  it('prevents stale worker from overwriting THANH_CONG after recovery bumped claimVersion (fencing)', async () => {
    const order = await createSurplusDoiSoatOrder(3);
    const key = `doi-soat:${order.maThanhToan}`;
    let resolveSlowGateway!: (val: RefundResult) => void;
    const slowPromise = new Promise<RefundResult>((resolve) => {
      resolveSlowGateway = resolve;
    });

    const slowSpy = jest.spyOn(adapter, 'requestRefund').mockImplementationOnce(async () => slowPromise);
    try {
      // Worker 1 starts refundDoiSoat and hangs waiting for slow gateway (trigger lazy supertest immediately)
      const worker1Req = request(app.getHttpServer())
        .post(`/api/v1/payments/reconciliation/${order.maDatVe}/refund`)
        .set('Authorization', `Bearer ${keToanToken}`)
        .send({ lyDo: 'Slow worker 1' })
        .then((res) => res);

      // Wait briefly until Worker 1 commits Phase 1 CHO_HOAN
      let pendingRow = null;
      for (let i = 0; i < 40; i++) {
        pendingRow = await prisma.hoanTien.findFirst({ where: { maDatVe: order.maDatVe } });
        if (pendingRow) break;
        await new Promise((r) => setTimeout(r, 25));
      }
      expect(pendingRow).not.toBeNull();

      // Simulate lease expiry while Worker 1 is stalled, and gateway already succeeded externally
      await prisma.hoanTien.update({
        where: { maHoanTien: pendingRow!.maHoanTien },
        data: { leaseExpiresAt: new Date(Date.now() - 10_000) },
      });
      adapter.recordExternalRefundForTest(key, {
        maGiaoDichHoan: `RF-FENCED-WIN-${randomUUID().slice(0, 8)}`,
        status: 'THANH_CONG',
      });

      // Worker 2 recovers to THANH_CONG (bumps claimVersion 1 -> 2)
      const recRes = await request(app.getHttpServer())
        .post(`/api/v1/after-sales/refunds/${pendingRow!.maHoanTien}/retry`)
        .set('Authorization', `Bearer ${keToanToken}`)
        .expect(201);
      expect(recRes.body.trangThai).toBe('THANH_CONG');

      // Now stale Worker 1 finally receives a late LOI response from network
      resolveSlowGateway({ maGiaoDichHoan: '', status: 'LOI' });
      await worker1Req;

      // DB MUST STILL be THANH_CONG — stale Worker 1 was fenced out!
      const finalRow = await prisma.hoanTien.findUniqueOrThrow({
        where: { maHoanTien: pendingRow!.maHoanTien },
      });
      expect(finalRow.trangThai).toBe('THANH_CONG');
      expect(finalRow.maGiaoDichHoan).toContain('RF-FENCED-WIN-');
    } finally {
      slowSpy.mockRestore();
    }
  });

  it('serializes concurrent recovery attempts on a stale CHO_HOAN row and enforces refund budget on LOI retry', async () => {
    const order = await createSurplusDoiSoatOrder(4);
    const key = `doi-soat:${order.maThanhToan}`;
    const row = await prisma.hoanTien.create({
      data: {
        maDatVe: order.maDatVe,
        maThanhToan: order.maThanhToan,
        loaiHoan: 'DOI_SOAT_DEN_MUON',
        maYeuCauHoan: key,
        soTien: order.soTien,
        trangThai: 'CHO_HOAN',
        lyDoLoi: null,
        leaseExpiresAt: new Date(Date.now() - 60_000),
        claimVersion: 1,
      },
    });

    const inqSpy = jest.spyOn(adapter, 'inquireRefundStatus').mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 150));
      return { maGiaoDichHoan: `RF-CONC-REC-${randomUUID().slice(0, 6)}`, status: 'THANH_CONG' };
    });

    try {
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          request(app.getHttpServer())
            .post(`/api/v1/after-sales/refunds/${row.maHoanTien}/retry`)
            .set('Authorization', `Bearer ${keToanToken}`),
        ),
      );
      const created = results.filter((r) => r.status === 201);
      const conflicts = results.filter((r) => r.status === 409);
      expect(created.length).toBeGreaterThanOrEqual(1);
      expect(created.length + conflicts.length).toBe(5);
      expect(inqSpy).toHaveBeenCalledTimes(1);
    } finally {
      inqSpy.mockRestore();
    }

    // Budget guard on LOI -> CHO_HOAN: payment already has 100% refunded (row is THANH_CONG);
    // retrying another LOI row on the same maThanhToan MUST fail with 409.
    const extraFailed = await prisma.hoanTien.create({
      data: {
        maDatVe: order.maDatVe,
        maThanhToan: order.maThanhToan,
        loaiHoan: 'HUY_VE',
        maYeuCauHoan: `over-budget:${randomUUID()}`,
        soTien: order.soTien,
        trangThai: 'LOI',
        claimVersion: 1,
      },
    });

    await request(app.getHttpServer())
      .post(`/api/v1/after-sales/refunds/${extraFailed.maHoanTien}/retry`)
      .set('Authorization', `Bearer ${keToanToken}`)
      .expect(409);

    // RBAC: passenger cannot invoke retryRefund
    await request(app.getHttpServer())
      .post(`/api/v1/after-sales/refunds/${extraFailed.maHoanTien}/retry`)
      .set('Authorization', `Bearer ${passengerToken}`)
      .expect(403);
  });

  it('recovers crashed refund across a real NestJS application restart with persistent external gateway state', async () => {
    // External persistent gateway ledger surviving across NestJS app lifecycles
    const persistentGatewayLedger = new Map<string, RefundResult>();
    const order = await createSurplusDoiSoatOrder(5);
    const key = `doi-soat:${order.maThanhToan}`;

    // Boot App Instance 1, claim CHO_HOAN, record gateway acceptance, simulate sudden crash (close app1 without finalizing DB)
    const mod1 = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app1 = mod1.createNestApplication();
    app1.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app1.init();

    let stuckId: string;
    try {
      const adapter1 = app1.get(MockSandboxPaymentAdapter);
      const prisma1 = app1.get(PrismaService);
      jest.spyOn(adapter1, 'requestRefund').mockImplementationOnce(async (input) => {
        if (input.idempotencyKey) {
          persistentGatewayLedger.set(input.idempotencyKey, {
            maGiaoDichHoan: `RF-RESTART-${randomUUID().slice(0, 8)}`,
            status: 'THANH_CONG',
          });
        }
        throw new Error('SIMULATED_SIGKILL_BEFORE_DB_WRITE');
      });

      await request(app1.getHttpServer())
        .post(`/api/v1/payments/reconciliation/${order.maDatVe}/refund`)
        .set('Authorization', `Bearer ${keToanToken}`)
        .send({ lyDo: 'Instance 1 crash test' })
        .expect(503);

      const stuck = await prisma1.hoanTien.findFirstOrThrow({ where: { maDatVe: order.maDatVe } });
      stuckId = stuck.maHoanTien;
      // Simulate process dying BEFORE catch block wrote lyDoLoi, and lease expired after downtime
      await prisma1.hoanTien.update({
        where: { maHoanTien: stuckId },
        data: { lyDoLoi: null, leaseExpiresAt: new Date(Date.now() - 120_000) },
      });
    } finally {
      await app1.close();
    }

    // Boot fresh App Instance 2 against the SAME PostgreSQL database
    const mod2 = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app2 = mod2.createNestApplication();
    app2.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app2.init();

    try {
      const adapter2 = app2.get(MockSandboxPaymentAdapter);
      const reqSpy2 = jest.spyOn(adapter2, 'requestRefund');
      jest.spyOn(adapter2, 'inquireRefundStatus').mockImplementation(async (k) => {
        return persistentGatewayLedger.get(k) ?? null;
      });

      const rec = await request(app2.getHttpServer())
        .post(`/api/v1/after-sales/refunds/${stuckId}/retry`)
        .set('Authorization', `Bearer ${keToanToken}`)
        .expect(201);

      expect(rec.body.trangThai).toBe('THANH_CONG');
      expect(rec.body.maGiaoDichHoan).toContain('RF-RESTART-');
      expect(reqSpy2).not.toHaveBeenCalled();
    } finally {
      await app2.close();
    }
  });
});
