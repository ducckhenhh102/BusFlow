import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { RedisService } from '../src/config/redis';
import { MockSandboxPaymentAdapter } from '../src/modules/payments/mock-sandbox.adapter';

describe('QA-035: Stale Refund Worker Audit Fencing Across Inquiry Outcomes', () => {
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
    const dep = new Date(Date.now() + 118 * 24 * 3600 * 1000);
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

  async function createStuckRefund(seatIdx: number) {
    const hold = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen, maTramLen: s1, maTramXuong: s2, maGheList: [seats[seatIdx]] })
      .expect(201);
    createdBookings.push(hold.body.maDatVe);

    const p1 = { maDatVe: hold.body.maDatVe, maGiaoDich: `QA35-P1-${randomUUID()}`, soTien: hold.body.tongTien, trangThai: 'THANH_CONG' };
    const p2 = { maDatVe: hold.body.maDatVe, maGiaoDich: `QA35-P2-${randomUUID()}`, soTien: hold.body.tongTien, trangThai: 'THANH_CONG' };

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

    const pay = await prisma.thanhToan.findFirstOrThrow({
      where: { maDatVe: hold.body.maDatVe, trangThai: 'DOI_SOAT' },
    });
    const key = `doi-soat:${pay.maThanhToan}`;
    const past = new Date(Date.now() - 86_400_000);
    const row = await prisma.hoanTien.create({
      data: {
        maDatVe: hold.body.maDatVe,
        maThanhToan: pay.maThanhToan,
        loaiHoan: 'DOI_SOAT_DEN_MUON',
        maYeuCauHoan: key,
        soTien: pay.soTien,
        trangThai: 'CHO_HOAN',
        lyDoLoi: null,
        processingStartedAt: past,
        leaseExpiresAt: past,
        claimVersion: 1,
      },
    });
    return { row, key };
  }

  it('fences stale worker so neither duplicate completion nor false failure/manual audit is recorded', async () => {
    const { row, key } = await createStuckRefund(0);
    adapter.recordExternalRefundForTest(key, {
      maGiaoDichHoan: `RF-QA35-OK-${randomUUID().slice(0, 8)}`,
      status: 'THANH_CONG',
    });

    const retry = () =>
      request(app.getHttpServer())
        .post(`/api/v1/after-sales/refunds/${row.maHoanTien}/retry`)
        .set('Authorization', `Bearer ${keToanToken}`);

    const origInquire = adapter.inquireRefundStatus.bind(adapter);
    const refundSpy = jest.spyOn(adapter, 'requestRefund');
    const inqSpy = jest.spyOn(adapter, 'inquireRefundStatus').mockImplementationOnce(async () => {
      // Worker A stalls; lease expires; Worker B completes THANH_CONG; Worker A returns late LOI
      const past = new Date(Date.now() - 86_400_000);
      await prisma.hoanTien.update({
        where: { maHoanTien: row.maHoanTien },
        data: { leaseExpiresAt: past, thoiGianCapNhat: past },
      });
      const workerB = await retry();
      expect(workerB.status).toBe(201);
      expect(workerB.body.trangThai).toBe('THANH_CONG');
      return { maGiaoDichHoan: '', status: 'LOI' };
    });

    try {
      const workerA = await retry();
      expect(workerA.status).toBe(201);
      expect(workerA.body.trangThai).toBe('THANH_CONG');

      expect(refundSpy).not.toHaveBeenCalled();
      expect(inqSpy).toHaveBeenCalledTimes(2);

      const completionLogs = await prisma.nhatKyKiemToan.count({
        where: { maDoiTuong: row.maHoanTien, hanhDong: 'RECONCILE_TIMEOUT_REFUND' },
      });
      const falseFailLogs = await prisma.nhatKyKiemToan.count({
        where: { maDoiTuong: row.maHoanTien, hanhDong: 'RECONCILE_REFUND_CONFIRMED_FAILED' },
      });
      expect(completionLogs).toBe(1);
      expect(falseFailLogs).toBe(0);

      const finalRow = await prisma.hoanTien.findUniqueOrThrow({ where: { maHoanTien: row.maHoanTien } });
      expect(finalRow.trangThai).toBe('THANH_CONG');
    } finally {
      inqSpy.mockRestore();
      refundSpy.mockRestore();
      void origInquire;
    }
  });
});
