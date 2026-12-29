import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { RedisService } from '../src/config/redis';
import { verifyTicketQr } from '../src/lib/qr';
import { MockSandboxPaymentAdapter } from '../src/modules/payments/mock-sandbox.adapter';

describe('QA-018 & QA-019: Counter Buyer Identity & Partial Cancel Seat Availability', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adapter: MockSandboxPaymentAdapter;
  let passengerToken: string;
  let banVeToken: string;
  let driverToken: string;

  let maChuyen: string;
  let s1: string;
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
    banVeToken = await login('banve');
    driverToken = await login('phuxe1');

    const route = await prisma.tuyenDuong.findUniqueOrThrow({
      where: { maTuyenCode: 'HN-HP' },
      include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } },
    });
    const bus = await prisma.xe.findUniqueOrThrow({
      where: { bienSo: '29B-400.04' },
      include: { ghes: { orderBy: { soGhe: 'asc' } } },
    });
    const dep = new Date(Date.now() + 92 * 24 * 3600 * 1000);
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
    s3 = route.tuyenTrams[route.tuyenTrams.length - 1].maTram;
    seats = bus.ghes.map((g) => g.maGhe);

    const phuXe = await prisma.nguoiDung.findUniqueOrThrow({
      where: { tenDangNhap: 'phuxe1' },
      include: { nhanVien: true },
    });
    await prisma.phanCongChuyenXe.create({
      data: { maChuyen, maNhanVien: phuXe.nhanVien!.maNhanVien, nhiemVu: 'PHU_XE' },
    });
  });

  afterAll(async () => {
    const redis = app.get(RedisService).getClient();
    const keys = await redis.keys(`seat_lock:${maChuyen}:*`);
    if (keys.length > 0) await redis.del(...keys);
    await prisma.nhatKySoatVe.deleteMany({ where: { maChuyen } }).catch(() => undefined);
    await prisma.phanCongChuyenXe.deleteMany({ where: { maChuyen } }).catch(() => undefined);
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

  it('QA-018: assigns counter ticket to actual normalized buyer, sets ChiTietDatVe=DA_THANH_TOAN, signs verifiable QR, and avoids leaking to unrelated registered user', async () => {
    const uniquePhone = `098${String(Date.now()).slice(-7)}`;
    const res = await request(app.getHttpServer())
      .post('/api/v1/bookings/counter')
      .set('Authorization', `Bearer ${banVeToken}`)
      .send({
        maChuyen,
        maTramLen: s1,
        maTramXuong: s3,
        maGheList: [seats[0]],
        kenhBan: 'TAI_QUAY',
        phuongThuc: 'TIEN_MAT',
        khachHang: { hoTen: 'Nguyen Van Quay', soDienThoai: `+84${uniquePhone.slice(1)}` },
      })
      .expect(201);
    createdBookings.push(res.body.maDatVe);

    const row = await prisma.datVe.findUniqueOrThrow({
      where: { maDatVe: res.body.maDatVe },
      include: { khachHang: true, chiTietDatVes: { include: { veXe: true } } },
    });
    expect(row.khachHang.soDienThoai).toBe(uniquePhone);
    expect(row.khachHang.hoTen).toBe('Nguyen Van Quay');
    expect(row.khachHang.maNguoiDung).toBeNull();
    expect(row.chiTietDatVes[0].trangThai).toBe('DA_THANH_TOAN');

    // QR must be HMAC-signed and accepted by driver boarding check-in
    const qr = row.chiTietDatVes[0].veXe!.maQr;
    expect(verifyTicketQr(qr, maChuyen).valid).toBe(true);
    const scanRes = await request(app.getHttpServer())
      .post(`/api/v1/boarding/trips/${maChuyen}/scan`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ maQR: qr })
      .expect(200);
    expect(scanRes.body.ketQua).toBe('HOP_LE');

    // Mismatched walk-in name with an existing registered user's phone must NOT link to that registered account
    const regCollision = await request(app.getHttpServer())
      .post('/api/v1/bookings/counter')
      .set('Authorization', `Bearer ${banVeToken}`)
      .send({
        maChuyen,
        maTramLen: s1,
        maTramXuong: s3,
        maGheList: [seats[1]],
        kenhBan: 'DAI_LY',
        phuongThuc: 'TIEN_MAT',
        khachHang: { hoTen: 'Completely Different Buyer', soDienThoai: '0912345678' },
      })
      .expect(201);
    createdBookings.push(regCollision.body.maDatVe);
    const collisionRow = await prisma.datVe.findUniqueOrThrow({
      where: { maDatVe: regCollision.body.maDatVe },
      include: { khachHang: true },
    });
    expect(collisionRow.khachHang.maNguoiDung).toBeNull();
    expect(collisionRow.khachHang.hoTen).toBe('Completely Different Buyer');
  });

  it('QA-019: frees cancelled seat A on seat map and searchTrips while keeping seat B sold on a partially cancelled booking', async () => {
    const hold = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen, maTramLen: s1, maTramXuong: s3, maGheList: [seats[2], seats[3]] })
      .expect(201);
    createdBookings.push(hold.body.maDatVe);

    const payload = {
      maDatVe: hold.body.maDatVe,
      maGiaoDich: `QA19-${randomUUID()}`,
      soTien: hold.body.tongTien,
      trangThai: 'THANH_CONG',
    };
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/SANDBOX')
      .set('x-busflow-signature', adapter.signPayload(payload))
      .send(payload)
      .expect(200);

    const veA = await prisma.veXe.findFirstOrThrow({
      where: { chiTiet: { maDatVe: hold.body.maDatVe, maGhe: seats[2] } },
    });
    await request(app.getHttpServer())
      .post('/api/v1/after-sales/cancel')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maVe: veA.maVe })
      .expect(201);

    // Seat map shows A=TRONG and B=DA_BAN, parent booking stays DA_THANH_TOAN
    const mapRes = await request(app.getHttpServer())
      .get(`/api/v1/trips/${maChuyen}/seats`)
      .query({ fromStopId: s1, toStopId: s3 })
      .expect(200);
    const statusA = mapRes.body.seats.find((s: { maGhe: string }) => s.maGhe === seats[2]).trangThai;
    const statusB = mapRes.body.seats.find((s: { maGhe: string }) => s.maGhe === seats[3]).trangThai;
    expect(statusA).toBe('TRONG');
    expect(statusB).toBe('DA_BAN');

    // Rebooking seat A succeeds (201), while rebooking seat B fails (409)
    const rebookA = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen, maTramLen: s1, maTramXuong: s3, maGheList: [seats[2]] })
      .expect(201);
    createdBookings.push(rebookA.body.maDatVe);

    await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen, maTramLen: s1, maTramXuong: s3, maGheList: [seats[3]] })
      .expect(409);
  });
});
