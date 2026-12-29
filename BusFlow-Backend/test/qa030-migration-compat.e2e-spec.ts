import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { signTicketQr } from '../src/lib/qr';

describe('QA-030: Legacy Migration Preflight & Safe Idempotent Backfill', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('runs preflight.sql cleanly, backfills ONLY unambiguous legacy CHO_THANH_TOAN_BU rows idempotently, and leaves ambiguous rows NULL', async () => {
    const preflightSql = readFileSync(join(__dirname, '../prisma/scripts/preflight.sql'), 'utf8');
    const backfillSql = readFileSync(join(__dirname, '../prisma/scripts/backfill-reschedule-binding.sql'), 'utf8');
    const updateStmt = backfillSql.split('-- Report remaining')[0].trim();

    const preflightRows = await prisma.$queryRawUnsafe<Array<{ check_name: string; anomaly_count: number }>>(
      preflightSql,
    );
    const negRow = preflightRows.find((r) => r.check_name === 'NEGATIVE_LOYALTY_POINTS');
    expect(negRow?.anomaly_count).toBe(0);

    const kh = await prisma.khachHang.findFirstOrThrow();
    const route = await prisma.tuyenDuong.findUniqueOrThrow({
      where: { maTuyenCode: 'HN-HP' },
      include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } },
    });
    const bus = await prisma.xe.findUniqueOrThrow({
      where: { bienSo: '29B-400.04' },
      include: { ghes: { orderBy: { soGhe: 'asc' } } },
    });
    const s1 = route.tuyenTrams[0].maTram;
    const s3 = route.tuyenTrams[route.tuyenTrams.length - 1].maTram;

    const dep = new Date(Date.now() + 120 * 24 * 3600 * 1000);
    const oldTrip = await prisma.chuyenXe.create({
      data: {
        maTuyen: route.maTuyen,
        maXe: bus.maXe,
        gioKhoiHanh: dep,
        gioDenDuKien: new Date(dep.getTime() + 3 * 3600 * 1000),
        giaVeCoBan: 200000,
        trangThai: 'MO_BAN',
      },
    });
    const newTrip = await prisma.chuyenXe.create({
      data: {
        maTuyen: route.maTuyen,
        maXe: bus.maXe,
        gioKhoiHanh: new Date(dep.getTime() + 24 * 3600 * 1000),
        gioDenDuKien: new Date(dep.getTime() + 27 * 3600 * 1000),
        giaVeCoBan: 300000,
        trangThai: 'MO_BAN',
      },
    });

    const createdDvs: string[] = [];
    const createdYcs: string[] = [];

    try {
      // Original ticket 1 (unambiguous legacy reschedule)
      const origDv1 = await prisma.datVe.create({
        data: {
          maKhachHang: kh.maKhachHang,
          maChuyen: oldTrip.maChuyen,
          kenhBan: 'TRUC_TUYEN',
          tongTien: 200000,
          trangThai: 'DA_THANH_TOAN',
          thoiHanThanhToan: new Date(),
        },
      });
      createdDvs.push(origDv1.maDatVe);
      const origCt1 = await prisma.chiTietDatVe.create({
        data: {
          maDatVe: origDv1.maDatVe,
          maChuyen: oldTrip.maChuyen,
          maGhe: bus.ghes[0].maGhe,
          giaVe: 200000,
          trangThai: 'DA_THANH_TOAN',
          maTramLen: s1,
          maTramXuong: s3,
          thuTuLen: 1,
          thuTuXuong: 3,
        },
      });
      const ve1Id = randomUUID();
      await prisma.veXe.create({
        data: { maVe: ve1Id, maChiTiet: origCt1.maChiTiet, maQr: signTicketQr(ve1Id, oldTrip.maChuyen), trangThai: 'HIEU_LUC' },
      });

      const ts = new Date();
      const topUpDv1 = await prisma.datVe.create({
        data: {
          maKhachHang: kh.maKhachHang,
          maChuyen: newTrip.maChuyen,
          kenhBan: 'TRUC_TUYEN',
          tongTien: 100000,
          trangThai: 'CHO_THANH_TOAN',
          thoiGianDat: ts,
          thoiHanThanhToan: new Date(ts.getTime() + 600_000),
        },
      });
      createdDvs.push(topUpDv1.maDatVe);
      await prisma.chiTietDatVe.create({
        data: {
          maDatVe: topUpDv1.maDatVe,
          maChuyen: newTrip.maChuyen,
          maGhe: bus.ghes[0].maGhe,
          giaVe: 300000,
          trangThai: 'CHO_THANH_TOAN',
          maTramLen: s1,
          maTramXuong: s3,
          thuTuLen: 1,
          thuTuXuong: 3,
        },
      });
      const legacyYc1 = await prisma.yeuCauDoiHuy.create({
        data: {
          maVe: ve1Id,
          loaiYeuCau: 'DOI_CHUYEN',
          chenhLechGia: 100000,
          maChuyenMoi: newTrip.maChuyen,
          maGheMoi: bus.ghes[0].maGhe,
          maTramLenMoi: s1,
          maTramXuongMoi: s3,
          maDatVeBu: null,
          thoiGian: ts,
          trangThai: 'CHO_THANH_TOAN_BU',
        },
      });
      createdYcs.push(legacyYc1.maYeuCau);

      // Legacy reschedule with NO matching top-up booking (or wrong amount normal booking) -> MUST stay NULL
      const legacyYcNoMatch = await prisma.yeuCauDoiHuy.create({
        data: {
          maVe: ve1Id,
          loaiYeuCau: 'DOI_CHUYEN',
          chenhLechGia: 100000,
          maChuyenMoi: newTrip.maChuyen,
          maGheMoi: bus.ghes[1].maGhe,
          maTramLenMoi: s1,
          maTramXuongMoi: s3,
          maDatVeBu: null,
          thoiGian: ts,
          trangThai: 'CHO_THANH_TOAN_BU',
        },
      });
      createdYcs.push(legacyYcNoMatch.maYeuCau);

      // Run backfill twice to verify idempotency
      await prisma.$executeRawUnsafe(updateStmt);
      await prisma.$executeRawUnsafe(updateStmt);

      const yc1After = await prisma.yeuCauDoiHuy.findUniqueOrThrow({ where: { maYeuCau: legacyYc1.maYeuCau } });
      const ycNoMatchAfter = await prisma.yeuCauDoiHuy.findUniqueOrThrow({ where: { maYeuCau: legacyYcNoMatch.maYeuCau } });

      expect(yc1After.maDatVeBu).toBe(topUpDv1.maDatVe);
      expect(ycNoMatchAfter.maDatVeBu).toBeNull();
    } finally {
      await prisma.yeuCauDoiHuy.deleteMany({ where: { maYeuCau: { in: createdYcs } } }).catch(() => undefined);
      await prisma.veXe.deleteMany({ where: { chiTiet: { maDatVe: { in: createdDvs } } } }).catch(() => undefined);
      await prisma.chiTietDatVe.deleteMany({ where: { maDatVe: { in: createdDvs } } }).catch(() => undefined);
      await prisma.datVe.deleteMany({ where: { maDatVe: { in: createdDvs } } }).catch(() => undefined);
      await prisma.chuyenXe.deleteMany({ where: { maChuyen: { in: [oldTrip.maChuyen, newTrip.maChuyen] } } }).catch(() => undefined);
    }
  });
});
