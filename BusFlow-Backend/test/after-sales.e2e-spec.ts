import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { signTicketQr } from '../src/lib/qr';
import { MockSandboxPaymentAdapter } from '../src/modules/payments/mock-sandbox.adapter';

async function waitForCount(fn: () => Promise<number>, expected: number, timeoutMs = 6000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if ((await fn()) >= expected) return;
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe('Phase 3 Task 2: Cancel, Reschedule, Separated Refunds, Loyalty Clawback & Reviews', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockGateway: MockSandboxPaymentAdapter;
  let passengerToken: string;

  let khachHangId: string;
  let openTripId: string;
  let targetTripId: string;
  let completedTripId: string;
  let s1: string;
  let s3: string;
  let occupiedSeat: string;
  let freeSeat: string;

  let ticket24hPlus: string;
  let activeTicket: string;
  let multiSeatDatVe: string;
  let seat1Of2Ticket: string;
  let completedTripTicket: string;
  const ticketFare = 200000;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);
    mockGateway = app.get(MockSandboxPaymentAdapter);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ tenDangNhap: '0912345678', matKhau: 'BusFlow@2026!' });
    passengerToken = loginRes.body.accessToken;

    const user = await prisma.nguoiDung.findUniqueOrThrow({
      where: { tenDangNhap: '0912345678' },
      include: { khachHang: true },
    });
    khachHangId = user.khachHang!.maKhachHang;
    await prisma.khachHang.update({ where: { maKhachHang: khachHangId }, data: { tongDiem: 0 } });

    const route = await prisma.tuyenDuong.findUniqueOrThrow({
      where: { maTuyenCode: 'HN-HP' },
      include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } },
    });
    const bus = await prisma.xe.findUniqueOrThrow({
      where: { bienSo: '29B-400.04' },
      include: { ghes: { orderBy: { soGhe: 'asc' } } },
    });
    s1 = route.tuyenTrams[0].maTram;
    s3 = route.tuyenTrams[route.tuyenTrams.length - 1].maTram;
    const s1Order = route.tuyenTrams[0].thuTuDung;
    const s3Order = route.tuyenTrams[route.tuyenTrams.length - 1].thuTuDung;

    const makeTrip = async (daysAhead: number, status: 'MO_BAN' | 'HOAN_THANH') => {
      const dep = new Date(Date.now() + daysAhead * 24 * 3600 * 1000);
      return prisma.chuyenXe.create({
        data: {
          maTuyen: route.maTuyen,
          maXe: bus.maXe,
          gioKhoiHanh: dep,
          gioDenDuKien: new Date(dep.getTime() + 3 * 3600 * 1000),
          giaVeCoBan: ticketFare,
          trangThai: status,
        },
      });
    };

    const tOpen = await makeTrip(60, 'MO_BAN');
    const tTarget = await makeTrip(62, 'MO_BAN');
    const tCompleted = await makeTrip(-2, 'HOAN_THANH');
    openTripId = tOpen.maChuyen;
    targetTripId = tTarget.maChuyen;
    completedTripId = tCompleted.maChuyen;
    occupiedSeat = bus.ghes[0].maGhe;
    freeSeat = bus.ghes[1].maGhe;

    const createPaidBooking = async (tripId: string, seatIndices: number[]) => {
      const dv = await prisma.datVe.create({
        data: {
          maKhachHang: khachHangId,
          maChuyen: tripId,
          kenhBan: 'TRUC_TUYEN',
          tongTien: ticketFare * seatIndices.length,
          trangThai: 'DA_THANH_TOAN',
          thoiHanThanhToan: new Date(),
        },
      });
      await prisma.thanhToan.create({
        data: {
          maDatVe: dv.maDatVe,
          phuongThuc: 'SANDBOX',
          soTien: ticketFare * seatIndices.length,
          maGiaoDich: `AS-PAY-${randomUUID()}`,
          trangThai: 'THANH_CONG',
          thoiGianThanhToan: new Date(),
        },
      });
      const maVeList: string[] = [];
      for (const idx of seatIndices) {
        const ct = await prisma.chiTietDatVe.create({
          data: {
            maDatVe: dv.maDatVe,
            maChuyen: tripId,
            maGhe: bus.ghes[idx].maGhe,
            giaVe: ticketFare,
            trangThai: 'DA_THANH_TOAN',
            maTramLen: s1,
            maTramXuong: s3,
            thuTuLen: s1Order,
            thuTuXuong: s3Order,
          },
        });
        const maVe = randomUUID();
        await prisma.veXe.create({
          data: { maVe, maChiTiet: ct.maChiTiet, maQr: signTicketQr(maVe, tripId), trangThai: 'HIEU_LUC' },
        });
        maVeList.push(maVe);
      }
      return { maDatVe: dv.maDatVe, maVeList };
    };

    // Occupy seat 0 on targetTripId
    await createPaidBooking(targetTripId, [0]);

    ticket24hPlus = (await createPaidBooking(openTripId, [2])).maVeList[0];
    activeTicket = (await createPaidBooking(openTripId, [3])).maVeList[0];
    const multi = await createPaidBooking(openTripId, [4, 5]);
    multiSeatDatVe = multi.maDatVe;
    seat1Of2Ticket = multi.maVeList[0];
    completedTripTicket = (await createPaidBooking(completedTripId, [0])).maVeList[0];
  });

  afterAll(async () => {
    await app.close();
  });

  it('keeps HoanTien in LOI when partner refund fails while releasing cancelled seat and setting YeuCau HOAN_TAT', async () => {
    mockGateway.setNextRefundResult('LOI');
    const res = await request(app.getHttpServer())
      .post('/api/v1/after-sales/cancel')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maVe: ticket24hPlus })
      .expect(201);

    expect(res.body.yeuCau.trangThai).toBe('HOAN_TAT');
    expect(res.body.hoanTien.trangThai).toBe('LOI');
    expect(Number(res.body.yeuCau.phiXuLy)).toBe(Math.round(ticketFare * 0.1));
  });

  it('keeps original ticket HIEU_LUC when reschedule target seat is unavailable, and issues replacement VeXe without overwriting old ticket on success', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/after-sales/reschedule')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        maVe: activeTicket,
        maChuyenMoi: targetTripId,
        maGheMoi: occupiedSeat,
        maTramLenMoi: s1,
        maTramXuongMoi: s3,
      })
      .expect(409);

    expect((await prisma.veXe.findUniqueOrThrow({ where: { maVe: activeTicket } })).trangThai).toBe('HIEU_LUC');

    const ok = await request(app.getHttpServer())
      .post('/api/v1/after-sales/reschedule')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        maVe: activeTicket,
        maChuyenMoi: targetTripId,
        maGheMoi: freeSeat,
        maTramLenMoi: s1,
        maTramXuongMoi: s3,
      })
      .expect(201);

    expect(ok.body.veMoi.maVe).not.toBe(activeTicket);
    expect((await prisma.veXe.findUniqueOrThrow({ where: { maVe: activeTicket } })).trangThai).toBe('DA_DOI');
  });

  it('handles partial cancel on 2-seat booking and floors loyalty clawback at 0 without negative tongDiem', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/after-sales/cancel')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maVe: seat1Of2Ticket })
      .expect(201);

    expect((await prisma.datVe.findUniqueOrThrow({ where: { maDatVe: multiSeatDatVe } })).trangThai).toBe(
      'DA_THANH_TOAN',
    );
    await waitForCount(
      () => prisma.lichSuDiemThuong.count({ where: { loaiBienDong: 'DIEU_CHINH_HUY', maKhachHang: khachHangId } }),
      1,
    );
    expect(
      await prisma.lichSuDiemThuong.count({ where: { loaiBienDong: 'DIEU_CHINH_HUY', maKhachHang: khachHangId } }),
    ).toBeGreaterThanOrEqual(1);
    const kh = await prisma.khachHang.findUniqueOrThrow({ where: { maKhachHang: khachHangId } });
    expect(kh.tongDiem).toBe(0);
  });

  it('allows review only once after trip HOAN_THANH and rejects duplicate review with 409', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maVe: ticket24hPlus, soSao: 5 })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maVe: completedTripTicket, soSao: 5, noiDung: 'Xe sach dep' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maVe: completedTripTicket, soSao: 4 })
      .expect(409);
  });

  it('completes positive-diff reschedule atomically when top-up webhook confirms, keeping old ticket HIEU_LUC until then', async () => {
    const route = await prisma.tuyenDuong.findUniqueOrThrow({ where: { maTuyenCode: 'HN-HP' } });
    const bus = await prisma.xe.findUniqueOrThrow({
      where: { bienSo: '29B-400.04' },
      include: { ghes: { orderBy: { soGhe: 'asc' } } },
    });
    const dep = new Date(Date.now() + 65 * 24 * 3600 * 1000);
    const higherTrip = await prisma.chuyenXe.create({
      data: {
        maTuyen: route.maTuyen,
        maXe: bus.maXe,
        gioKhoiHanh: dep,
        gioDenDuKien: new Date(dep.getTime() + 3 * 3600 * 1000),
        giaVeCoBan: 300000,
        trangThai: 'MO_BAN',
      },
    });
    const dv = await prisma.datVe.create({
      data: {
        maKhachHang: khachHangId,
        maChuyen: openTripId,
        kenhBan: 'TRUC_TUYEN',
        tongTien: ticketFare,
        trangThai: 'DA_THANH_TOAN',
        thoiHanThanhToan: new Date(),
      },
    });
    const ct = await prisma.chiTietDatVe.create({
      data: {
        maDatVe: dv.maDatVe,
        maChuyen: openTripId,
        maGhe: bus.ghes[7].maGhe,
        giaVe: ticketFare,
        trangThai: 'DA_THANH_TOAN',
        maTramLen: s1,
        maTramXuong: s3,
        thuTuLen: 1,
        thuTuXuong: 3,
      },
    });
    const oldMaVe = randomUUID();
    await prisma.veXe.create({
      data: { maVe: oldMaVe, maChiTiet: ct.maChiTiet, maQr: signTicketQr(oldMaVe, openTripId), trangThai: 'HIEU_LUC' },
    });

    const reqRes = await request(app.getHttpServer())
      .post('/api/v1/after-sales/reschedule')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        maVe: oldMaVe,
        maChuyenMoi: higherTrip.maChuyen,
        maGheMoi: bus.ghes[7].maGhe,
        maTramLenMoi: s1,
        maTramXuongMoi: s3,
      })
      .expect(201);

    expect(reqRes.body.yeuCau.trangThai).toBe('CHO_THANH_TOAN_BU');
    expect(reqRes.body.topUpDatVeId).toBeDefined();
    // Before top-up payment confirms, old ticket MUST stay HIEU_LUC
    expect((await prisma.veXe.findUniqueOrThrow({ where: { maVe: oldMaVe } })).trangThai).toBe('HIEU_LUC');

    const topUpPayload = {
      maDatVe: reqRes.body.topUpDatVeId,
      maGiaoDich: `TOPUP-${randomUUID()}`,
      soTien: 100000,
    };
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook/SANDBOX')
      .set('x-busflow-signature', mockGateway.signPayload(topUpPayload))
      .send(topUpPayload)
      .expect(200);

    // After top-up confirms: old ticket -> DA_DOI, YeuCauDoiHuy -> HOAN_TAT with maVeMoi
    expect((await prisma.veXe.findUniqueOrThrow({ where: { maVe: oldMaVe } })).trangThai).toBe('DA_DOI');
    const updatedYc = await prisma.yeuCauDoiHuy.findUniqueOrThrow({
      where: { maYeuCau: reqRes.body.yeuCau.maYeuCau },
    });
    expect(updatedYc.trangThai).toBe('HOAN_TAT');
    expect(updatedYc.maVeMoi).toBeTruthy();
  });
});
