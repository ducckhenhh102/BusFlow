import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { RabbitMqService } from '../src/config/rabbitmq';

async function waitForCount(fn: () => Promise<number>, expected: number, timeoutMs = 6000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if ((await fn()) >= expected) return;
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe('Task 5: RabbitMQ Notification & Loyalty Workers', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let rabbit: RabbitMqService;
  let maKhachHang: string;
  let maNguoiDung: string;
  let maDatVe: string;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    rabbit = app.get(RabbitMqService);

    const user = await prisma.nguoiDung.findUniqueOrThrow({
      where: { tenDangNhap: '0912345678' },
      include: { khachHang: true },
    });
    maNguoiDung = user.maNguoiDung;
    maKhachHang = user.khachHang!.maKhachHang;

    const trip = await prisma.chuyenXe.findUniqueOrThrow({
      where: { maChuyen: '00000000-0000-4000-8000-000000000101' },
    });
    const dv = await prisma.datVe.create({
      data: {
        maKhachHang,
        maChuyen: trip.maChuyen,
        kenhBan: 'TRUC_TUYEN',
        tongTien: 350000,
        trangThai: 'DA_THANH_TOAN',
        thoiHanThanhToan: new Date(),
      },
    });
    maDatVe = dv.maDatVe;
  });

  afterAll(async () => {
    await prisma.lichSuDiemThuong.deleteMany({ where: { maDatVe } }).catch(() => undefined);
    await prisma.thongBao.deleteMany({ where: { maDatVe } }).catch(() => undefined);
    await prisma.datVe.deleteMany({ where: { maDatVe } }).catch(() => undefined);
    await app.close();
  });

  it('processes duplicate booking.confirmed eventId only once for both ThongBao and LichSuDiemThuong', async () => {
    const eventId = `evt-booking-dup-${Date.now()}`;
    const evt = {
      eventId,
      maDatVe,
      maKhachHang,
      maNguoiDung,
      lienHe: '0912345678',
      tongTienThucTra: 350000,
    };
    await rabbit.publish('booking.confirmed', evt);
    await rabbit.publish('booking.confirmed', evt);

    await waitForCount(() => prisma.lichSuDiemThuong.count({ where: { maSuKien: `loyalty:${eventId}` } }), 1);
    await waitForCount(() => prisma.thongBao.count({ where: { maSuKien: `notify:${eventId}` } }), 1);

    expect(await prisma.lichSuDiemThuong.count({ where: { maSuKien: `loyalty:${eventId}` } })).toBe(1);
    expect(await prisma.thongBao.count({ where: { maSuKien: `notify:${eventId}` } })).toBe(1);
  });

  it('persists ThongBao with nguoi_nhan_lien_he for walk-in TAI_QUAY customer (maNguoiDung = null)', async () => {
    const eventId = `evt-walkin-${Date.now()}`;
    await rabbit.publish('booking.confirmed', {
      eventId,
      maDatVe,
      maKhachHang,
      maNguoiDung: null,
      lienHe: '0988111222',
      tongTienThucTra: 200000,
    });
    await waitForCount(() => prisma.thongBao.count({ where: { maSuKien: `notify:${eventId}` } }), 1);
    const tb = await prisma.thongBao.findUniqueOrThrow({ where: { maSuKien: `notify:${eventId}` } });
    expect(tb.maNguoiDung).toBeNull();
    expect(tb.nguoiNhanLienHe).toBe('0988111222');
    expect(tb.trangThai).toBe('DA_GUI');
  });
});
