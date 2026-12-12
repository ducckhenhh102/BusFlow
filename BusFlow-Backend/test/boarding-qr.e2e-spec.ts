import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { signTicketQr } from '../src/lib/qr';

describe('Phase 3 Task 1: Atomic QR Boarding & NhatKySoatVe', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let assignedDriverToken: string;
  let unassignedDriverToken: string;

  let maChuyen: string;
  let otherChuyen: string;
  let validQr: string;
  let cancelledQr: string;
  let otherTripQr: string;
  const createdBookings: string[] = [];

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const login = async (tenDangNhap: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ tenDangNhap, matKhau: 'BusFlow@2026!' });
      return res.body.accessToken as string;
    };
    assignedDriverToken = await login('taixe1');
    unassignedDriverToken = await login('taixe2');

    const trip = await prisma.chuyenXe.findUniqueOrThrow({
      where: { maChuyen: '00000000-0000-4000-8000-000000000101' },
      include: {
        tuyen: { include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } } },
        xe: { include: { ghes: { orderBy: { soGhe: 'asc' } } } },
      },
    });
    const trip2 = await prisma.chuyenXe.findUniqueOrThrow({
      where: { maChuyen: '00000000-0000-4000-8000-000000000102' },
      include: {
        tuyen: { include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } } },
        xe: { include: { ghes: { orderBy: { soGhe: 'asc' } } } },
      },
    });
    maChuyen = trip.maChuyen;
    otherChuyen = trip2.maChuyen;

    const driver1 = (
      await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: 'taixe1' }, include: { nhanVien: true } })
    ).nhanVien!;
    const driver2 = (
      await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: 'taixe2' }, include: { nhanVien: true } })
    ).nhanVien!;
    await prisma.phanCongChuyenXe.deleteMany({
      where: { maChuyen, maNhanVien: driver2.maNhanVien },
    });
    await prisma.phanCongChuyenXe.upsert({
      where: { maChuyen_maNhanVien: { maChuyen, maNhanVien: driver1.maNhanVien } },
      update: {},
      create: { maChuyen, maNhanVien: driver1.maNhanVien, nhiemVu: 'TAI_XE_CHINH' },
    });

    const kh = await prisma.khachHang.findFirstOrThrow();
    const s1 = trip.tuyen.tuyenTrams[0];
    const sLast = trip.tuyen.tuyenTrams[trip.tuyen.tuyenTrams.length - 1];

    const createTicket = async (
      targetTrip: typeof trip,
      seatIdx: number,
      veStatus: 'HIEU_LUC' | 'DA_HUY',
      ctStatus: 'DA_THANH_TOAN' | 'DA_HUY',
    ) => {
      const ts1 = targetTrip.tuyen.tuyenTrams[0];
      const tsLast = targetTrip.tuyen.tuyenTrams[targetTrip.tuyen.tuyenTrams.length - 1];
      const dv = await prisma.datVe.create({
        data: {
          maKhachHang: kh.maKhachHang,
          maChuyen: targetTrip.maChuyen,
          kenhBan: 'TRUC_TUYEN',
          tongTien: 150000,
          trangThai: veStatus === 'DA_HUY' ? 'DA_HUY' : 'DA_THANH_TOAN',
          thoiHanThanhToan: new Date(),
        },
      });
      createdBookings.push(dv.maDatVe);
      const ct = await prisma.chiTietDatVe.create({
        data: {
          maDatVe: dv.maDatVe,
          maChuyen: targetTrip.maChuyen,
          maGhe: targetTrip.xe.ghes[seatIdx].maGhe,
          giaVe: 150000,
          trangThai: ctStatus,
          maTramLen: ts1.maTram,
          maTramXuong: tsLast.maTram,
          thuTuLen: ts1.thuTuDung,
          thuTuXuong: tsLast.thuTuDung,
        },
      });
      const maVe = randomUUID();
      const maQr = signTicketQr(maVe, targetTrip.maChuyen);
      await prisma.veXe.create({
        data: { maVe, maChiTiet: ct.maChiTiet, maQr, trangThai: veStatus },
      });
      return maQr;
    };

    validQr = await createTicket(trip, 5, 'HIEU_LUC', 'DA_THANH_TOAN');
    cancelledQr = await createTicket(trip, 6, 'DA_HUY', 'DA_HUY');
    otherTripQr = await createTicket(trip2, 5, 'HIEU_LUC', 'DA_THANH_TOAN');
    expect(s1.maTram).not.toBe(sLast.maTram);
  });

  afterAll(async () => {
    await prisma.nhatKySoatVe.deleteMany({ where: { maChuyen } }).catch(() => undefined);
    if (createdBookings.length > 0) {
      await prisma.veXe.deleteMany({ where: { chiTiet: { maDatVe: { in: createdBookings } } } }).catch(() => undefined);
      await prisma.chiTietDatVe.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
      await prisma.datVe.deleteMany({ where: { maDatVe: { in: createdBookings } } }).catch(() => undefined);
    }
    await app.close();
  });

  it('blocks unassigned driver from scanning with HTTP 403', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/boarding/trips/${maChuyen}/scan`)
      .set('Authorization', `Bearer ${unassignedDriverToken}`)
      .send({ maQR: validQr })
      .expect(403);
  });

  it('allows exactly 1 HOP_LE and 4 DA_SU_DUNG under 5 concurrent scans and records all 5 NhatKySoatVe rows', async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app.getHttpServer())
          .post(`/api/v1/boarding/trips/${maChuyen}/scan`)
          .set('Authorization', `Bearer ${assignedDriverToken}`)
          .send({ maQR: validQr })
          .expect(200),
      ),
    );
    const codes = results.map((r) => r.body.ketQua);
    expect(codes.filter((c) => c === 'HOP_LE')).toHaveLength(1);
    expect(codes.filter((c) => c === 'DA_SU_DUNG')).toHaveLength(4);
    expect(await prisma.nhatKySoatVe.count({ where: { maChuyen, maQrNhap: validQr } })).toBe(5);
  });

  it('logs SAI_CHUYEN, DA_HUY, and KHONG_HOP_LE accurately without throwing 500', async () => {
    const wrong = await request(app.getHttpServer())
      .post(`/api/v1/boarding/trips/${maChuyen}/scan`)
      .set('Authorization', `Bearer ${assignedDriverToken}`)
      .send({ maQR: otherTripQr })
      .expect(200);
    expect(wrong.body.ketQua).toBe('SAI_CHUYEN');

    const cancelled = await request(app.getHttpServer())
      .post(`/api/v1/boarding/trips/${maChuyen}/scan`)
      .set('Authorization', `Bearer ${assignedDriverToken}`)
      .send({ maQR: cancelledQr })
      .expect(200);
    expect(cancelled.body.ketQua).toBe('DA_HUY');

    const forged = await request(app.getHttpServer())
      .post(`/api/v1/boarding/trips/${maChuyen}/scan`)
      .set('Authorization', `Bearer ${assignedDriverToken}`)
      .send({ maQR: 'BF.fake.1234.deadbeefdeadbeef' })
      .expect(200);
    expect(forged.body.ketQua).toBe('KHONG_HOP_LE');
  });
});
