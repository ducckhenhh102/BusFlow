import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { RedisService } from '../src/config/redis';
import { verifyTicketQr } from '../src/lib/qr';
import { MockSandboxPaymentAdapter } from '../src/modules/payments/mock-sandbox.adapter';

describe('QA-015 & QA-016: Webhook Outcome Validation & Confirmed Booking Preservation', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adapter: MockSandboxPaymentAdapter;
  let passengerToken: string;
  let keToanToken: string;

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

    const route = await prisma.tuyenDuong.findUniqueOrThrow({
      where: { maTuyenCode: 'HN-HP' },
      include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } },
    });
    const bus = await prisma.xe.findUniqueOrThrow({
      where: { bienSo: '29B-400.04' },
      include: { ghes: { orderBy: { soGhe: 'asc' } } },
    });
    const dep = new Date(Date.now() + 90 * 24 * 3600 * 1000);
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

  async function holdSeat(seatIdx: number, from = s1, to = s3) {
    const res = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen, maTramLen: from, maTramXuong: to, maGheList: [seats[seatIdx]] })
      .expect(201);
    createdBookings.push(res.body.maDatVe);
    return { maDatVe: res.body.maDatVe as string, soTien: res.body.tongTien as number };
  }

  function sendWebhook(payload: Record<string, unknown>) {
    return request(app.getHttpServer())
      .post('/api/v1/payments/webhook/SANDBOX')
      .set('x-busflow-signature', adapter.signPayload(payload))
      .send(payload);
  }

  it('QA-015: rejects unknown statuses, never issues tickets/invoices for THAT_BAI or CHO_XU_LY, allows retry success, and ignores late THAT_BAI after THANH_CONG', async () => {
    const order = await holdSeat(0);

    // Unknown / empty status -> 400
    await sendWebhook({ ...order, maGiaoDich: `UNK-${randomUUID()}`, trangThai: 'WEIRD_STATUS' }).expect(400);
    await sendWebhook({ ...order, maGiaoDich: `EMP-${randomUUID()}`, trangThai: '' }).expect(400);
    expect(await prisma.veXe.count({ where: { chiTiet: { maDatVe: order.maDatVe } } })).toBe(0);

    // CHO_XU_LY -> 200 but 0 tickets, 0 invoices
    const pendingRes = await sendWebhook({
      ...order,
      maGiaoDich: `PEND-${randomUUID()}`,
      trangThai: 'CHO_XU_LY',
    }).expect(200);
    expect(pendingRes.body.status).toBe('CHO_XU_LY');
    expect(await prisma.veXe.count({ where: { chiTiet: { maDatVe: order.maDatVe } } })).toBe(0);
    expect(await prisma.hoaDon.count({ where: { maDatVe: order.maDatVe } })).toBe(0);

    // THAT_BAI -> 200, 0 tickets, booking remains CHO_THANH_TOAN for retry
    const failRes = await sendWebhook({
      ...order,
      maGiaoDich: `FAIL-${randomUUID()}`,
      trangThai: 'THAT_BAI',
    }).expect(200);
    expect(failRes.body.status).toBe('THAT_BAI');
    expect(await prisma.veXe.count({ where: { chiTiet: { maDatVe: order.maDatVe } } })).toBe(0);
    expect((await prisma.datVe.findUniqueOrThrow({ where: { maDatVe: order.maDatVe } })).trangThai).toBe('CHO_THANH_TOAN');

    // Retry with THANH_CONG -> issues exactly 1 ticket & 1 invoice
    const okRes = await sendWebhook({
      ...order,
      maGiaoDich: `OK-${randomUUID()}`,
      trangThai: 'THANH_CONG',
    }).expect(200);
    expect(okRes.body.status).toBe('THANH_CONG');
    expect(await prisma.veXe.count({ where: { chiTiet: { maDatVe: order.maDatVe } } })).toBe(1);
    expect(await prisma.hoaDon.count({ where: { maDatVe: order.maDatVe } })).toBe(1);

    // Late THAT_BAI callback after THANH_CONG MUST NOT downgrade confirmed booking
    await sendWebhook({
      ...order,
      maGiaoDich: `LATE-FAIL-${randomUUID()}`,
      trangThai: 'THAT_BAI',
    }).expect(200);
    const dv = await prisma.datVe.findUniqueOrThrow({
      where: { maDatVe: order.maDatVe },
      include: { chiTietDatVes: true },
    });
    expect(dv.trangThai).toBe('DA_THANH_TOAN');
    expect(dv.chiTietDatVes[0].trangThai).toBe('DA_THANH_TOAN');
  });

  it('QA-016: preserves confirmed booking/seats/QR on a second different payment reference, isolates surplus into DOI_SOAT without double revenue, and reconciles only the surplus payment', async () => {
    const order = await holdSeat(1, s1, s2);
    const tx1 = `TX1-${randomUUID()}`;
    const tx2 = `TX2-${randomUUID()}`;

    await sendWebhook({ ...order, maGiaoDich: tx1, trangThai: 'THANH_CONG' }).expect(200);
    const dupRes = await sendWebhook({ ...order, maGiaoDich: tx2, trangThai: 'THANH_CONG' }).expect(200);
    expect(dupRes.body.status).toBe('DOI_SOAT');

    const dv = await prisma.datVe.findUniqueOrThrow({
      where: { maDatVe: order.maDatVe },
      include: { chiTietDatVes: { include: { veXe: true } }, thanhToans: true },
    });
    expect(dv.trangThai).toBe('DA_THANH_TOAN');
    expect(dv.chiTietDatVes[0].trangThai).toBe('DA_THANH_TOAN');
    expect(await prisma.hoaDon.count({ where: { maDatVe: order.maDatVe } })).toBe(1);
    expect(await prisma.veXe.count({ where: { chiTiet: { maDatVe: order.maDatVe } } })).toBe(1);
    expect(verifyTicketQr(dv.chiTietDatVes[0].veXe!.maQr, maChuyen).valid).toBe(true);

    // Confirmed payment count = 1, surplus DOI_SOAT payment count = 1
    expect(dv.thanhToans.filter((t) => t.trangThai === 'THANH_CONG')).toHaveLength(1);
    expect(dv.thanhToans.filter((t) => t.trangThai === 'DOI_SOAT')).toHaveLength(1);

    // Re-holding same seat/segment returns 409, while adjacent segment [s2, s3) still succeeds!
    await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen, maTramLen: s1, maTramXuong: s2, maGheList: [seats[1]] })
      .expect(409);

    const adj = await holdSeat(1, s2, s3);
    expect(adj.maDatVe).toBeTruthy();

    // Accounting reconciliation refunds ONLY the surplus DOI_SOAT payment
    const refundRes = await request(app.getHttpServer())
      .post(`/api/v1/payments/reconciliation/${order.maDatVe}/refund`)
      .set('Authorization', `Bearer ${keToanToken}`)
      .send({ lyDo: 'Hoan tien thanh toan trung ma giao dich' })
      .expect(201);
    const surplusTx = dv.thanhToans.find((t) => t.maGiaoDich === tx2)!;
    expect(refundRes.body.maThanhToan).toBe(surplusTx.maThanhToan);
    expect(refundRes.body.trangThai).toBe('THANH_CONG');
  });
});
