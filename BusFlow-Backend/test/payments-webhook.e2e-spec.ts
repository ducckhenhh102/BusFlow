import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { RedisService } from '../src/config/redis';
import { verifyTicketQr } from '../src/lib/qr';
import { MockSandboxPaymentAdapter } from '../src/modules/payments/mock-sandbox.adapter';

describe('Task 3 & 4: Payments Webhook Idempotency, HMAC, Late DOI_SOAT & QR E-Ticket', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adapter: MockSandboxPaymentAdapter;
  let passengerToken: string;

  let maChuyen: string;
  let s1: string;
  let s3: string;
  let seat1: string;
  let seat2: string;
  const createdBookings: string[] = [];

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);
    adapter = app.get(MockSandboxPaymentAdapter);

    const redis = app.get(RedisService).getClient();
    const staleKeys = await redis.keys('seat_lock:00000000-0000-4000-8000-000000000101:*');
    if (staleKeys.length > 0) await redis.del(...staleKeys);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ tenDangNhap: '0912345678', matKhau: 'BusFlow@2026!' });
    passengerToken = loginRes.body.accessToken;

    const trip = await prisma.chuyenXe.findUniqueOrThrow({
      where: { maChuyen: '00000000-0000-4000-8000-000000000101' },
      include: {
        tuyen: { include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } } },
        xe: { include: { ghes: { orderBy: { soGhe: 'asc' } } } },
      },
    });
    maChuyen = trip.maChuyen;
    s1 = trip.tuyen.tuyenTrams[0].maTram;
    s3 = trip.tuyen.tuyenTrams[trip.tuyen.tuyenTrams.length - 1].maTram;
    seat1 = trip.xe.ghes[2].maGhe;
    seat2 = trip.xe.ghes[3].maGhe;
  });

  afterAll(async () => {
    if (createdBookings.length > 0) {
      await prisma.lichSuDiemThuong.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.veXe.deleteMany({ where: { chiTiet: { maDatVe: { in: createdBookings } } } }).catch(() => undefined);
      await prisma.hoaDon.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.thanhToan.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.chiTietDatVe.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.datVe.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
    }
    await app.close();
  });

  it('rejects forged HMAC signature with 401 and amount mismatch with 400, then handles 10 concurrent identical webhooks idempotently', async () => {
    const hold = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen, maTramLen: s1, maTramXuong: s3, maGheList: [seat1] })
      .expect(201);
    createdBookings.push(hold.body.maDatVe);

    const validPayload = {
      maDatVe: hold.body.maDatVe,
      maGiaoDich: `SBX-IDEMP-${Date.now()}`,
      soTien: hold.body.tongTien,
    };
    const wrongAmountPayload = { ...validPayload, soTien: hold.body.tongTien + 1000 };

    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/SANDBOX')
      .set('x-busflow-signature', 'bad-sig')
      .send(validPayload)
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/SANDBOX')
      .set('x-busflow-signature', adapter.signPayload(wrongAmountPayload))
      .send(wrongAmountPayload)
      .expect(400);

    const sig = adapter.signPayload(validPayload);
    await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app.getHttpServer())
          .post('/api/v1/payments/webhook/SANDBOX')
          .set('x-busflow-signature', sig)
          .send(validPayload),
      ),
    );

    expect(await prisma.thanhToan.count({ where: { maGiaoDich: validPayload.maGiaoDich } })).toBe(1);
    expect(await prisma.hoaDon.count({ where: { maDatVe: validPayload.maDatVe } })).toBe(1);
    expect(await prisma.veXe.count({ where: { chiTiet: { maDatVe: validPayload.maDatVe } } })).toBe(1);

    const ve = await prisma.veXe.findFirstOrThrow({ where: { chiTiet: { maDatVe: validPayload.maDatVe } } });
    expect(verifyTicketQr(ve.maQr, maChuyen)).toEqual({ valid: true, maVe: ve.maVe });
  });

  it('isolates late payment arriving after thoi_han_thanh_toan into DOI_SOAT without issuing VeXe', async () => {
    const hold = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen, maTramLen: s1, maTramXuong: s3, maGheList: [seat2] })
      .expect(201);
    createdBookings.push(hold.body.maDatVe);

    await prisma.datVe.update({
      where: { maDatVe: hold.body.maDatVe },
      data: { thoiHanThanhToan: new Date(Date.now() - 2000) },
    });

    const latePayload = {
      maDatVe: hold.body.maDatVe,
      maGiaoDich: `SBX-LATE-${Date.now()}`,
      soTien: hold.body.tongTien,
    };
    const res = await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/SANDBOX')
      .set('x-busflow-signature', adapter.signPayload(latePayload))
      .send(latePayload)
      .expect(200);

    expect(res.body.status).toBe('DOI_SOAT');
    expect(await prisma.veXe.count({ where: { chiTiet: { maDatVe: hold.body.maDatVe } } })).toBe(0);
    const dv = await prisma.datVe.findUniqueOrThrow({ where: { maDatVe: hold.body.maDatVe } });
    expect(dv.trangThai).toBe('DOI_SOAT');
  });
});
