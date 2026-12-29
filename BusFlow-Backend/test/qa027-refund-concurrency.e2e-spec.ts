import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { RedisService } from '../src/config/redis';
import { MockSandboxPaymentAdapter } from '../src/modules/payments/mock-sandbox.adapter';

describe('QA-027: Atomic Refund Concurrency, Budget, Timeout & Crash Recovery', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adapter: MockSandboxPaymentAdapter;
  let passengerToken: string;
  let keToanToken: string;
  let dieuHanhToken: string;

  let maChuyen: string;
  let s1: string;
  let s2: string;
  let s3: string;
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
    dieuHanhToken = await login('dieuhanh');

    const route = await prisma.tuyenDuong.findUniqueOrThrow({
      where: { maTuyenCode: 'HN-HP' },
      include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } },
    });
    const bus = await prisma.xe.findUniqueOrThrow({
      where: { bienSo: '29B-400.04' },
      include: { ghes: { orderBy: { soGhe: 'asc' } } },
    });
    const dep = new Date(Date.now() + 110 * 24 * 3600 * 1000);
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
    s3 = route.tuyenTrams[route.tuyenTrams.length - 1].maTram;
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

    const p1 = { maDatVe: hold.body.maDatVe, maGiaoDich: `P1-${randomUUID()}`, soTien: hold.body.tongTien, trangThai: 'THANH_CONG' };
    const p2 = { maDatVe: hold.body.maDatVe, maGiaoDich: `P2-${randomUUID()}`, soTien: hold.body.tongTien, trangThai: 'THANH_CONG' };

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

    return { maDatVe: hold.body.maDatVe as string, soTien: hold.body.tongTien as number };
  }

  it('blocks unauthorized users (403) and allows exactly 1 refund across 10 concurrent requests with 500ms gateway delay', async () => {
    const order = await createSurplusDoiSoatOrder(0);

    await request(app.getHttpServer())
      .post(`/api/v1/payments/reconciliation/${order.maDatVe}/refund`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ lyDo: 'Unauthorized attempt' })
      .expect(403);

    const orig = adapter.requestRefund.bind(adapter);
    const spy = jest.spyOn(adapter, 'requestRefund').mockImplementation(async (input) => {
      await new Promise((r) => setTimeout(r, 500));
      return orig(input);
    });

    try {
      const results = await Promise.all(
        Array.from({ length: 10 }, () =>
          request(app.getHttpServer())
            .post(`/api/v1/payments/reconciliation/${order.maDatVe}/refund`)
            .set('Authorization', `Bearer ${keToanToken}`)
            .send({ lyDo: '10-way concurrent refund' }),
        ),
      );
      const created = results.filter((r) => r.status === 201);
      const conflicts = results.filter((r) => r.status === 409);
      expect(created).toHaveLength(1);
      expect(conflicts).toHaveLength(9);
      expect(spy).toHaveBeenCalledTimes(1);

      const rows = await prisma.hoanTien.findMany({ where: { maDatVe: order.maDatVe } });
      expect(rows).toHaveLength(1);
      expect(rows[0].trangThai).toBe('THANH_CONG');
      expect(rows[0].maYeuCauHoan).toBeTruthy();

      // Retry after completion MUST return 409 and NOT call gateway again
      await request(app.getHttpServer())
        .post(`/api/v1/payments/reconciliation/${order.maDatVe}/refund`)
        .set('Authorization', `Bearer ${keToanToken}`)
        .send({ lyDo: 'Post-success retry' })
        .expect(409);
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('handles 50 concurrent refund requests with exactly 1 gateway call and 1 successful HoanTien record', async () => {
    const order = await createSurplusDoiSoatOrder(1);
    const orig = adapter.requestRefund.bind(adapter);
    const spy = jest.spyOn(adapter, 'requestRefund').mockImplementation(async (input) => {
      await new Promise((r) => setTimeout(r, 150));
      return orig(input);
    });

    try {
      const results = await Promise.all(
        Array.from({ length: 50 }, () =>
          request(app.getHttpServer())
            .post(`/api/v1/payments/reconciliation/${order.maDatVe}/refund`)
            .set('Authorization', `Bearer ${keToanToken}`)
            .send({ lyDo: '50-way storm' }),
        ),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(49);
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('reuses the exact same idempotencyKey when retrying after definitive gateway LOI, and reconciles timeout/crash via inquiry without issuing a duplicate refund', async () => {
    // Part 1: Definitive LOI -> retry reuses exact same idempotencyKey
    const order1 = await createSurplusDoiSoatOrder(2);
    adapter.setNextRefundResult('LOI');
    const seenKeys: string[] = [];
    const orig = adapter.requestRefund.bind(adapter);
    const spy = jest.spyOn(adapter, 'requestRefund').mockImplementation(async (input) => {
      if (input.idempotencyKey) seenKeys.push(input.idempotencyKey);
      return orig(input);
    });

    try {
      const failRes = await request(app.getHttpServer())
        .post(`/api/v1/payments/reconciliation/${order1.maDatVe}/refund`)
        .set('Authorization', `Bearer ${keToanToken}`)
        .send({ lyDo: 'Definitive LOI then retry' })
        .expect(201);
      expect(failRes.body.trangThai).toBe('LOI');

      const retryRes = await request(app.getHttpServer())
        .post(`/api/v1/payments/reconciliation/${order1.maDatVe}/refund`)
        .set('Authorization', `Bearer ${keToanToken}`)
        .send({ lyDo: 'Retry after LOI' })
        .expect(201);
      expect(retryRes.body.trangThai).toBe('THANH_CONG');
      expect(seenKeys).toHaveLength(2);
      expect(seenKeys[0]).toBe(seenKeys[1]);
    } finally {
      spy.mockRestore();
    }

    // Part 2: Gateway timeout after accepting refund (crash recovery) -> stays CHO_HOAN, blocks duplicate refundDoiSoat, and retryRefund reconciles via inquiry
    const order2 = await createSurplusDoiSoatOrder(3);
    const timeoutSpy = jest.spyOn(adapter, 'requestRefund').mockImplementationOnce(async (input) => {
      if (input.idempotencyKey) {
        adapter.recordExternalRefundForTest(input.idempotencyKey, {
          maGiaoDichHoan: `RF-RECOVERED-${randomUUID().slice(0, 8)}`,
          status: 'THANH_CONG',
        });
      }
      throw new Error('ETIMEDOUT waiting for gateway response');
    });

    try {
      await request(app.getHttpServer())
        .post(`/api/v1/payments/reconciliation/${order2.maDatVe}/refund`)
        .set('Authorization', `Bearer ${keToanToken}`)
        .send({ lyDo: 'Simulated timeout after gateway accepted' })
        .expect(503);

      const pendingRow = await prisma.hoanTien.findFirstOrThrow({ where: { maDatVe: order2.maDatVe } });
      expect(pendingRow.trangThai).toBe('CHO_HOAN');
      expect(pendingRow.lyDoLoi).toContain('TIMEOUT_OR_UNKNOWN');

      // Calling refundDoiSoat again while in CHO_HOAN MUST return 409 (never create 2nd refund!)
      await request(app.getHttpServer())
        .post(`/api/v1/payments/reconciliation/${order2.maDatVe}/refund`)
        .set('Authorization', `Bearer ${keToanToken}`)
        .send({ lyDo: 'Must not double-refund during unknown state' })
        .expect(409);

      // Calling retryRefund reconciles via inquireRefundStatus -> THANH_CONG without calling requestRefund again!
      const recRes = await request(app.getHttpServer())
        .post(`/api/v1/after-sales/refunds/${pendingRow.maHoanTien}/retry`)
        .set('Authorization', `Bearer ${keToanToken}`)
        .expect(201);
      expect(recRes.body.trangThai).toBe('THANH_CONG');
      expect(timeoutSpy).toHaveBeenCalledTimes(1);
    } finally {
      timeoutSpy.mockRestore();
    }
  });

  it('preserves valid partial ticket refunds on a 2-seat booking while keeping total refunded <= original payment', async () => {
    const hold = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen, maTramLen: s1, maTramXuong: s3, maGheList: [seats[4], seats[5]] })
      .expect(201);
    createdBookings.push(hold.body.maDatVe);

    const pay = { maDatVe: hold.body.maDatVe, maGiaoDich: `PART-${randomUUID()}`, soTien: hold.body.tongTien, trangThai: 'THANH_CONG' };
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/SANDBOX')
      .set('x-busflow-signature', adapter.signPayload(pay))
      .send(pay)
      .expect(200);

    const tickets = await prisma.veXe.findMany({ where: { chiTiet: { maDatVe: hold.body.maDatVe } } });
    expect(tickets).toHaveLength(2);

    // Cancel both seats sequentially -> 2 separate partial HoanTien rows on same maThanhToan MUST both succeed
    const c1 = await request(app.getHttpServer())
      .post('/api/v1/after-sales/cancel')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maVe: tickets[0].maVe })
      .expect(201);
    const c2 = await request(app.getHttpServer())
      .post('/api/v1/after-sales/cancel')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maVe: tickets[1].maVe })
      .expect(201);

    expect(c1.body.hoanTien.trangThai).toBe('THANH_CONG');
    expect(c2.body.hoanTien.trangThai).toBe('THANH_CONG');
    const refunds = await prisma.hoanTien.findMany({ where: { maDatVe: hold.body.maDatVe, trangThai: 'THANH_CONG' } });
    expect(refunds).toHaveLength(2);
    const totalRefunded = refunds.reduce((s, r) => s + Number(r.soTien), 0);
    expect(totalRefunded).toBeLessThanOrEqual(hold.body.tongTien);
  });
});
