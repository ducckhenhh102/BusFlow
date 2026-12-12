import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { RedisService } from '../src/config/redis';
import { SeatLockService } from '../src/modules/booking/seat-lock.service';

describe('Task 2: Booking Search, Seat Map, Hold, Lazy Expiry & Counter Conflict', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let seatLock: SeatLockService;
  let passengerToken: string;
  let passenger2Token: string;
  let banVeToken: string;

  let maChuyen: string;
  let s1: string;
  let s2: string;
  let s3: string;
  let s1Order: number;
  let s3Order: number;
  let seatA1: string;
  let seatA2: string;
  const createdBookings: string[] = [];

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);
    seatLock = app.get(SeatLockService);
    const redis = app.get(RedisService).getClient();
    const staleKeys = await redis.keys('seat_lock:00000000-0000-4000-8000-000000000101:*');
    if (staleKeys.length > 0) await redis.del(...staleKeys);

    const login = async (tenDangNhap: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ tenDangNhap, matKhau: 'BusFlow@2026!' });
      return res.body.accessToken as string;
    };
    passengerToken = await login('0912345678');
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ tenDangNhap: '0999888777', matKhau: 'BusFlow@2026!', hoTen: 'Khach 2', soDienThoai: '0999888777' })
      .catch(() => undefined);
    passenger2Token = await login('0999888777');
    banVeToken = await login('banve');

    const trip = await prisma.chuyenXe.findUniqueOrThrow({
      where: { maChuyen: '00000000-0000-4000-8000-000000000101' },
      include: {
        tuyen: { include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } } },
        xe: { include: { ghes: { orderBy: { soGhe: 'asc' } } } },
      },
    });
    maChuyen = trip.maChuyen;
    s1 = trip.tuyen.tuyenTrams[0].maTram;
    s1Order = trip.tuyen.tuyenTrams[0].thuTuDung;
    s2 = trip.tuyen.tuyenTrams[1].maTram;
    s3 = trip.tuyen.tuyenTrams[trip.tuyen.tuyenTrams.length - 1].maTram;
    s3Order = trip.tuyen.tuyenTrams[trip.tuyen.tuyenTrams.length - 1].thuTuDung;
    seatA1 = trip.xe.ghes[0].maGhe;
    seatA2 = trip.xe.ghes[1].maGhe;
  });

  afterAll(async () => {
    if (createdBookings.length > 0) {
      await prisma.veXe.deleteMany({ where: { chiTiet: { maDatVe: { in: createdBookings } } } }).catch(() => undefined);
      await prisma.hoaDon.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.thanhToan.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.chiTietDatVe.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.datVe.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
    }
    await app.close();
  });

  it('searches trips and returns segment seat map', async () => {
    const trip = await prisma.chuyenXe.findUniqueOrThrow({ where: { maChuyen } });
    const dateStr = new Date(trip.gioKhoiHanh.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);

    const searchRes = await request(app.getHttpServer())
      .get('/api/v1/trips/search')
      .query({ fromStopId: s1, toStopId: s3, date: dateStr })
      .expect(200);
    expect(Array.isArray(searchRes.body)).toBe(true);
    expect(searchRes.body.some((t: any) => t.maChuyen === maChuyen)).toBe(true);

    const mapRes = await request(app.getHttpServer())
      .get(`/api/v1/trips/${maChuyen}/seats`)
      .query({ fromStopId: s1, toStopId: s3 })
      .expect(200);
    expect(mapRes.body.seats.length).toBeGreaterThan(0);
  });

  it('freezes ChiTietDatVe.gia_ve at hold creation even if ChuyenXe.gia_ve_co_ban changes later, and lazily expires stale hold', async () => {
    const origTrip = await prisma.chuyenXe.findUniqueOrThrow({ where: { maChuyen } });
    const hold = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen, maTramLen: s1, maTramXuong: s3, maGheList: [seatA1] })
      .expect(201);
    createdBookings.push(hold.body.maDatVe);

    await prisma.chuyenXe.update({ where: { maChuyen }, data: { giaVeCoBan: 999000 } });
    const saved = await prisma.chiTietDatVe.findFirstOrThrow({ where: { maDatVe: hold.body.maDatVe } });
    expect(Number(saved.giaVe)).toBe(Number(hold.body.chiTiet[0].giaVe));
    await prisma.chuyenXe.update({ where: { maChuyen }, data: { giaVeCoBan: origTrip.giaVeCoBan } });

    // Simulate second-601 race: DB hold expired before cron ran, Redis lock released/expired
    await prisma.datVe.update({
      where: { maDatVe: hold.body.maDatVe },
      data: { thoiHanThanhToan: new Date(Date.now() - 5000) },
    });
    await seatLock.release({ maChuyen, maGhe: seatA1, thuTuLen: s1Order, thuTuXuong: s3Order, token: hold.body.maTokenGiuCho });

    const hold2 = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen, maTramLen: s1, maTramXuong: s3, maGheList: [seatA1] })
      .expect(201);
    createdBookings.push(hold2.body.maDatVe);
  });

  it('rejects counter cash sale with 409 SEAT_LOCKED when online passenger holds seat in Redis', async () => {
    const hold = await request(app.getHttpServer())
      .post('/api/v1/bookings/hold')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maChuyen, maTramLen: s1, maTramXuong: s2, maGheList: [seatA2] })
      .expect(201);
    createdBookings.push(hold.body.maDatVe);

    await request(app.getHttpServer())
      .post('/api/v1/bookings/counter')
      .set('Authorization', `Bearer ${banVeToken}`)
      .send({
        maChuyen,
        maTramLen: s1,
        maTramXuong: s3,
        maGheList: [seatA2],
        kenhBan: 'TAI_QUAY',
        phuongThuc: 'TIEN_MAT',
        khachHang: { hoTen: 'Khach Quay', soDienThoai: '0988777666' },
      })
      .expect(409);
  });
});
