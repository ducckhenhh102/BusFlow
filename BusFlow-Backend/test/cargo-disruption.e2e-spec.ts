import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { signTicketQr } from '../src/lib/qr';

async function waitForCount(fn: () => Promise<number>, expected: number, timeoutMs = 6000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if ((await fn()) >= expected) return;
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe('Phase 3 Task 3: Cargo Capacity Lock, Surcharges & Bulk Disruption Alerts', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let dieuHanhToken: string;

  let cargoTripId: string;
  let tripWith2Passengers: string;
  let cancellableTrip: string;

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
    adminToken = await login('admin');
    dieuHanhToken = await login('dieuhanh');

    const route = await prisma.tuyenDuong.findUniqueOrThrow({
      where: { maTuyenCode: 'HN-HP' },
      include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } },
    });
    const bus = await prisma.xe.findUniqueOrThrow({
      where: { bienSo: '29B-400.04' },
      include: { ghes: { orderBy: { soGhe: 'asc' } } },
    });
    await prisma.xe.update({ where: { maXe: bus.maXe }, data: { taiTrongKhoangHang: 1000 } });

    const makeTrip = async (daysAhead: number) => {
      const dep = new Date(Date.now() + daysAhead * 24 * 3600 * 1000);
      return prisma.chuyenXe.create({
        data: {
          maTuyen: route.maTuyen,
          maXe: bus.maXe,
          gioKhoiHanh: dep,
          gioDenDuKien: new Date(dep.getTime() + 3 * 3600 * 1000),
          giaVeCoBan: 180000,
          trangThai: 'MO_BAN',
        },
      });
    };

    cargoTripId = (await makeTrip(70)).maChuyen;
    await makeTrip(71); // suggested next trip
    tripWith2Passengers = (await makeTrip(72)).maChuyen;
    cancellableTrip = (await makeTrip(73)).maChuyen;

    const kh = await prisma.khachHang.findFirstOrThrow();
    const s1 = route.tuyenTrams[0];
    const sLast = route.tuyenTrams[route.tuyenTrams.length - 1];

    const addPaidBooking = async (tripId: string, seatIdx: number) => {
      const dv = await prisma.datVe.create({
        data: {
          maKhachHang: kh.maKhachHang,
          maChuyen: tripId,
          kenhBan: 'TRUC_TUYEN',
          tongTien: 180000,
          trangThai: 'DA_THANH_TOAN',
          thoiHanThanhToan: new Date(),
        },
      });
      await prisma.thanhToan.create({
        data: {
          maDatVe: dv.maDatVe,
          phuongThuc: 'SANDBOX',
          soTien: 180000,
          maGiaoDich: `CD-PAY-${randomUUID()}`,
          trangThai: 'THANH_CONG',
          thoiGianThanhToan: new Date(),
        },
      });
      const ct = await prisma.chiTietDatVe.create({
        data: {
          maDatVe: dv.maDatVe,
          maChuyen: tripId,
          maGhe: bus.ghes[seatIdx].maGhe,
          giaVe: 180000,
          trangThai: 'DA_THANH_TOAN',
          maTramLen: s1.maTram,
          maTramXuong: sLast.maTram,
          thuTuLen: s1.thuTuDung,
          thuTuXuong: sLast.thuTuDung,
        },
      });
      const maVe = randomUUID();
      await prisma.veXe.create({
        data: { maVe, maChiTiet: ct.maChiTiet, maQr: signTicketQr(maVe, tripId), trangThai: 'HIEU_LUC' },
      });
    };

    await addPaidBooking(tripWith2Passengers, 0);
    await addPaidBooking(tripWith2Passengers, 1);
    await addPaidBooking(cancellableTrip, 0);
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows only 1 of 2 concurrent 600kg cargo shipments on a 1000kg vehicle and suggests next trips on 409', async () => {
    const cargo600kg = {
      maChuyen: cargoTripId,
      nguoiGui: 'Anh A',
      sdtNguoiGui: '0901112223',
      nguoiNhan: 'Chi B',
      sdtNguoiNhan: '0904445556',
      khoiLuong: 600,
    };

    const [r1, r2] = await Promise.all([
      request(app.getHttpServer()).post('/api/v1/cargo').set('Authorization', `Bearer ${adminToken}`).send(cargo600kg),
      request(app.getHttpServer()).post('/api/v1/cargo').set('Authorization', `Bearer ${adminToken}`).send(cargo600kg),
    ]);

    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    const rejected = r1.status === 409 ? r1 : r2;
    expect(Array.isArray(rejected.body.suggestedTrips)).toBe(true);
    expect(rejected.body.suggestedTrips.length).toBeGreaterThanOrEqual(1);
  });

  it('fans out deduplicated ThongBao notifications to all active passengers on gate/time disruption', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/schedules/${tripWith2Passengers}/disruption`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ congDon: 'Cong B2', lyDo: 'Dieu chinh ben' })
      .expect(200);

    await waitForCount(() => prisma.thongBao.count({ where: { maChuyen: tripWith2Passengers } }), 2);
    expect(await prisma.thongBao.count({ where: { maChuyen: tripWith2Passengers } })).toBe(2);
  });

  it('creates 100% fee-waived HoanTien (HUY_CHUYEN_NHA_XE) for paid tickets when ops cancels a trip', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/schedules/${cancellableTrip}/cancel`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ lyDo: 'Bao lu' })
      .expect(200);

    const refunds = await prisma.hoanTien.findMany({ where: { loaiHoan: 'HUY_CHUYEN_NHA_XE' } });
    expect(refunds.length).toBeGreaterThanOrEqual(1);
    expect(Number(refunds[0].soTien)).toBe(180000);
  });
});
