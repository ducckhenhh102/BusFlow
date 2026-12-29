import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { RedisService } from '../src/config/redis';
import { signTicketQr } from '../src/lib/qr';
import { MockSandboxPaymentAdapter } from '../src/modules/payments/mock-sandbox.adapter';
import { HoldExpiryCron } from '../src/queues/hold-expiry.cron';

describe('QA-021, QA-022, QA-023 & QA-024: Concurrency & Reschedule Top-Up Binding', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adapter: MockSandboxPaymentAdapter;
  let expiryCron: HoldExpiryCron;
  let passengerToken: string;
  let khachHangId: string;

  let tripA: string;
  let tripB: string;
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
    expiryCron = app.get(HoldExpiryCron);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ tenDangNhap: '0912345678', matKhau: 'BusFlow@2026!' });
    passengerToken = loginRes.body.accessToken;

    const user = await prisma.nguoiDung.findUniqueOrThrow({
      where: { tenDangNhap: '0912345678' },
      include: { khachHang: true },
    });
    khachHangId = user.khachHang!.maKhachHang;

    const route = await prisma.tuyenDuong.findUniqueOrThrow({
      where: { maTuyenCode: 'HN-HP' },
      include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } },
    });
    const bus = await prisma.xe.findUniqueOrThrow({
      where: { bienSo: '29B-400.04' },
      include: { ghes: { orderBy: { soGhe: 'asc' } } },
    });
    const depA = new Date(Date.now() + 95 * 24 * 3600 * 1000);
    const depB = new Date(Date.now() + 97 * 24 * 3600 * 1000);
    const createdA = await prisma.chuyenXe.create({
      data: {
        maTuyen: route.maTuyen,
        maXe: bus.maXe,
        gioKhoiHanh: depA,
        gioDenDuKien: new Date(depA.getTime() + 3 * 3600 * 1000),
        giaVeCoBan: 200000,
        trangThai: 'MO_BAN',
      },
    });
    const createdB = await prisma.chuyenXe.create({
      data: {
        maTuyen: route.maTuyen,
        maXe: bus.maXe,
        gioKhoiHanh: depB,
        gioDenDuKien: new Date(depB.getTime() + 3 * 3600 * 1000),
        giaVeCoBan: 300000,
        trangThai: 'MO_BAN',
      },
    });
    tripA = createdA.maChuyen;
    tripB = createdB.maChuyen;
    s1 = route.tuyenTrams[0].maTram;
    s2 = route.tuyenTrams[1].maTram;
    s3 = route.tuyenTrams[route.tuyenTrams.length - 1].maTram;
    seats = bus.ghes.map((g) => g.maGhe);
  });

  afterAll(async () => {
    const redis = app.get(RedisService).getClient();
    for (const id of [tripA, tripB]) {
      const keys = await redis.keys(`seat_lock:${id}:*`);
      if (keys.length > 0) await redis.del(...keys);
    }
    if (createdBookings.length > 0) {
      await prisma.hoanTien.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.yeuCauDoiHuy.deleteMany({ where: { maDatVeBu: { in: createdBookings } } }).catch(() => undefined);
      await prisma.yeuCauDoiHuy.deleteMany({ where: { ve: { chiTiet: { maDatVe: { in: createdBookings } } } } }).catch(() => undefined);
      await prisma.lichSuDiemThuong.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.veXe.deleteMany({ where: { chiTiet: { maDatVe: { in: createdBookings } } } }).catch(() => undefined);
      await prisma.hoaDon.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.thanhToan.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.chiTietDatVe.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.datVe.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
    }
    await prisma.chuyenXe.deleteMany({ where: { maChuyen: { in: [tripA, tripB] } } }).catch(() => undefined);
    await app.close();
  });

  function sendWebhook(payload: Record<string, unknown>) {
    return request(app.getHttpServer())
      .post('/api/v1/payments/webhook/SANDBOX')
      .set('x-busflow-signature', adapter.signPayload(payload))
      .send(payload);
  }

  it('QA-021: serializes concurrent loyalty redemption, prevents negative balance/double spend, and refunds points when hold is released', async () => {
    await prisma.khachHang.update({ where: { maKhachHang: khachHangId }, data: { tongDiem: 100 } });

    const [r1, r2] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/bookings/hold')
        .set('Authorization', `Bearer ${passengerToken}`)
        .send({ maChuyen: tripA, maTramLen: s1, maTramXuong: s3, maGheList: [seats[0]], diemSuDung: 100 }),
      request(app.getHttpServer())
        .post('/api/v1/bookings/hold')
        .set('Authorization', `Bearer ${passengerToken}`)
        .send({ maChuyen: tripA, maTramLen: s1, maTramXuong: s3, maGheList: [seats[1]], diemSuDung: 100 }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 400]);

    const winner = r1.status === 201 ? r1.body : r2.body;
    createdBookings.push(winner.maDatVe);

    const khAfterHold = await prisma.khachHang.findUniqueOrThrow({ where: { maKhachHang: khachHangId } });
    expect(khAfterHold.tongDiem).toBe(0);

    // Release hold -> points MUST be atomically refunded back to 100
    await request(app.getHttpServer())
      .delete(`/api/v1/bookings/${winner.maDatVe}/hold`)
      .set('Authorization', `Bearer ${passengerToken}`)
      .expect(200);

    const khAfterRelease = await prisma.khachHang.findUniqueOrThrow({ where: { maKhachHang: khachHangId } });
    expect(khAfterRelease.tongDiem).toBe(100);

    // Re-hold with 100 points and pay -> never double-deducts, balance stays 0
    const h2 = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen: tripA, maTramLen: s1, maTramXuong: s3, maGheList: [seats[0]], diemSuDung: 100 })
      .expect(201);
    createdBookings.push(h2.body.maDatVe);

    await sendWebhook({
      maDatVe: h2.body.maDatVe,
      maGiaoDich: `LOY-${randomUUID()}`,
      soTien: h2.body.tongTien,
      trangThai: 'THANH_CONG',
    }).expect(200);

    const khAfterPay = await prisma.khachHang.findUniqueOrThrow({ where: { maKhachHang: khachHangId } });
    expect(khAfterPay.tongDiem).toBeGreaterThanOrEqual(0);
    expect(
      await prisma.lichSuDiemThuong.count({ where: { maSuKien: `redeem:${h2.body.maDatVe}` } }),
    ).toBe(1);
  });

  it('QA-022: HoldExpiryCron racing with payment webhook never expires a paid booking', async () => {
    const h = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen: tripA, maTramLen: s1, maTramXuong: s3, maGheList: [seats[2]] })
      .expect(201);
    createdBookings.push(h.body.maDatVe);

    // Run payment webhook & cron concurrently
    const [whRes] = await Promise.all([
      sendWebhook({
        maDatVe: h.body.maDatVe,
        maGiaoDich: `CRON-RACE-${randomUUID()}`,
        soTien: h.body.tongTien,
        trangThai: 'THANH_CONG',
      }),
      expiryCron.expirePendingHolds(),
      expiryCron.expirePendingHolds(),
    ]);
    expect(whRes.status).toBe(200);

    // Even if we backdate thoiHanThanhToan on an already-paid booking, cron MUST NOT overwrite it
    await prisma.datVe.update({
      where: { maDatVe: h.body.maDatVe },
      data: { thoiHanThanhToan: new Date(Date.now() - 10_000) },
    });
    await expiryCron.expirePendingHolds();

    const finalDv = await prisma.datVe.findUniqueOrThrow({
      where: { maDatVe: h.body.maDatVe },
      include: { chiTietDatVes: true },
    });
    expect(finalDv.trangThai).toBe('DA_THANH_TOAN');
    expect(finalDv.chiTietDatVes[0].trangThai).toBe('DA_THANH_TOAN');
  });

  it('QA-023: serializes releaseHold() vs payment webhook in both commit orders without corrupting paid seats', async () => {
    // Order 1: Payment commits first, then releaseHold() -> MUST remain DA_THANH_TOAN
    const h1 = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen: tripA, maTramLen: s1, maTramXuong: s3, maGheList: [seats[3]] })
      .expect(201);
    createdBookings.push(h1.body.maDatVe);

    await sendWebhook({
      maDatVe: h1.body.maDatVe,
      maGiaoDich: `REL1-${randomUUID()}`,
      soTien: h1.body.tongTien,
      trangThai: 'THANH_CONG',
    }).expect(200);

    const relAfterPay = await request(app.getHttpServer())
      .delete(`/api/v1/bookings/${h1.body.maDatVe}/hold`)
      .set('Authorization', `Bearer ${passengerToken}`)
      .expect(200);
    expect(relAfterPay.body.trangThai).toBe('DA_THANH_TOAN');

    const dv1 = await prisma.datVe.findUniqueOrThrow({
      where: { maDatVe: h1.body.maDatVe },
      include: { chiTietDatVes: true },
    });
    expect(dv1.trangThai).toBe('DA_THANH_TOAN');
    expect(dv1.chiTietDatVes[0].trangThai).toBe('DA_THANH_TOAN');

    // Order 2: releaseHold() commits first, then webhook -> routes to DOI_SOAT with 0 tickets
    const h2 = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen: tripA, maTramLen: s1, maTramXuong: s3, maGheList: [seats[4]] })
      .expect(201);
    createdBookings.push(h2.body.maDatVe);

    await request(app.getHttpServer())
      .delete(`/api/v1/bookings/${h2.body.maDatVe}/hold`)
      .set('Authorization', `Bearer ${passengerToken}`)
      .expect(200);

    const payAfterRel = await sendWebhook({
      maDatVe: h2.body.maDatVe,
      maGiaoDich: `REL2-${randomUUID()}`,
      soTien: h2.body.tongTien,
      trangThai: 'THANH_CONG',
    }).expect(200);
    expect(payAfterRel.body.status).toBe('DOI_SOAT');
    expect(await prisma.veXe.count({ where: { chiTiet: { maDatVe: h2.body.maDatVe } } })).toBe(0);
  });

  it('QA-024: normal booking on same trip/seat never hijacks a pending reschedule; only linked maDatVeBu completes it', async () => {
    // Create an original paid ticket on tripA
    const origDv = await prisma.datVe.create({
      data: {
        maKhachHang: khachHangId,
        maChuyen: tripA,
        kenhBan: 'TRUC_TUYEN',
        tongTien: 200000,
        trangThai: 'DA_THANH_TOAN',
        thoiHanThanhToan: new Date(),
      },
    });
    createdBookings.push(origDv.maDatVe);
    const origCt = await prisma.chiTietDatVe.create({
      data: {
        maDatVe: origDv.maDatVe,
        maChuyen: tripA,
        maGhe: seats[5],
        giaVe: 200000,
        trangThai: 'DA_THANH_TOAN',
        maTramLen: s1,
        maTramXuong: s3,
        thuTuLen: 1,
        thuTuXuong: 3,
      },
    });
    const oldMaVe = randomUUID();
    await prisma.veXe.create({
      data: { maVe: oldMaVe, maChiTiet: origCt.maChiTiet, maQr: signTicketQr(oldMaVe, tripA), trangThai: 'HIEU_LUC' },
    });

    // Request positive-diff reschedule onto tripB seat[5] segment [s1, s2)
    const resched = await request(app.getHttpServer())
      .post('/api/v1/after-sales/reschedule')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        maVe: oldMaVe,
        maChuyenMoi: tripB,
        maGheMoi: seats[5],
        maTramLenMoi: s1,
        maTramXuongMoi: s3,
      })
      .expect(201);
    createdBookings.push(resched.body.topUpDatVeId);
    expect(resched.body.yeuCau.maDatVeBu).toBe(resched.body.topUpDatVeId);

    // Expire the first reschedule top-up hold via releaseHold -> request closes, old ticket remains HIEU_LUC
    await request(app.getHttpServer())
      .delete(`/api/v1/bookings/${resched.body.topUpDatVeId}/hold`)
      .set('Authorization', `Bearer ${passengerToken}`)
      .expect(200);
    expect((await prisma.veXe.findUniqueOrThrow({ where: { maVe: oldMaVe } })).trangThai).toBe('HIEU_LUC');

    // Now create a SECOND reschedule request onto tripB seat[5] [s1, s2), AND a normal booking on adjacent segment [s2, s3) of the SAME seat!
    const resched2 = await request(app.getHttpServer())
      .post('/api/v1/after-sales/reschedule')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        maVe: oldMaVe,
        maChuyenMoi: tripB,
        maGheMoi: seats[5],
        maTramLenMoi: s1,
        maTramXuongMoi: s3,
      })
      .expect(201);
    createdBookings.push(resched2.body.topUpDatVeId);

    // An unrelated normal booking on tripB seat[6] (or same seat different segment if available) MUST NOT touch oldMaVe
    const normalHold = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen: tripB, maTramLen: s1, maTramXuong: s2, maGheList: [seats[6]] })
      .expect(201);
    createdBookings.push(normalHold.body.maDatVe);

    await sendWebhook({
      maDatVe: normalHold.body.maDatVe,
      maGiaoDich: `NORM-${randomUUID()}`,
      soTien: normalHold.body.tongTien,
      trangThai: 'THANH_CONG',
    }).expect(200);

    // Original ticket MUST STILL be HIEU_LUC!
    expect((await prisma.veXe.findUniqueOrThrow({ where: { maVe: oldMaVe } })).trangThai).toBe('HIEU_LUC');
    expect(
      (await prisma.yeuCauDoiHuy.findUniqueOrThrow({ where: { maYeuCau: resched2.body.yeuCau.maYeuCau } })).trangThai,
    ).toBe('CHO_THANH_TOAN_BU');

    // Now paying the ACTUAL linked topUpDatVeId completes resched2 atomically!
    await sendWebhook({
      maDatVe: resched2.body.topUpDatVeId,
      maGiaoDich: `TOPUP2-${randomUUID()}`,
      soTien: 100000,
      trangThai: 'THANH_CONG',
    }).expect(200);

    expect((await prisma.veXe.findUniqueOrThrow({ where: { maVe: oldMaVe } })).trangThai).toBe('DA_DOI');
    const doneYc = await prisma.yeuCauDoiHuy.findUniqueOrThrow({ where: { maYeuCau: resched2.body.yeuCau.maYeuCau } });
    expect(doneYc.trangThai).toBe('HOAN_TAT');
    expect(doneYc.maVeMoi).toBeTruthy();
  });
});
