import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  LoaiBienDongDiem,
  Prisma,
  TrangThaiChiTietDatVe,
  TrangThaiDatVe,
  TrangThaiYeuCauDoiHuy,
} from '@prisma/client';
import { PrismaService } from '../config/db';

export async function expireStaleHoldsInTx(
  tx: Prisma.TransactionClient,
  now: Date,
  maChuyen?: string,
): Promise<string[]> {
  const locked = maChuyen
    ? await tx.$queryRaw<Array<{ ma_dat_ve: string; ma_khach_hang: string; diem_su_dung: number }>>`
        SELECT ma_dat_ve, ma_khach_hang, diem_su_dung
        FROM dat_ve
        WHERE ma_chuyen = ${maChuyen}::uuid
          AND trang_thai = 'CHO_THANH_TOAN'
          AND thoi_han_thanh_toan < ${now}
        FOR UPDATE SKIP LOCKED
      `
    : await tx.$queryRaw<Array<{ ma_dat_ve: string; ma_khach_hang: string; diem_su_dung: number }>>`
        SELECT ma_dat_ve, ma_khach_hang, diem_su_dung
        FROM dat_ve
        WHERE trang_thai = 'CHO_THANH_TOAN'
          AND thoi_han_thanh_toan < ${now}
        FOR UPDATE SKIP LOCKED
      `;

  if (locked.length === 0) return [];
  const ids = locked.map((r) => r.ma_dat_ve);

  await tx.datVe.updateMany({
    where: {
      maDatVe: { in: ids },
      trangThai: TrangThaiDatVe.CHO_THANH_TOAN,
      thoiHanThanhToan: { lt: now },
    },
    data: { trangThai: TrangThaiDatVe.HET_HAN },
  });

  await tx.chiTietDatVe.updateMany({
    where: {
      maDatVe: { in: ids },
      trangThai: TrangThaiChiTietDatVe.CHO_THANH_TOAN,
    },
    data: { trangThai: TrangThaiChiTietDatVe.HET_HAN },
  });

  // QA-024: Close any pending positive-diff reschedule tied to an expired top-up booking
  await tx.yeuCauDoiHuy.updateMany({
    where: {
      maDatVeBu: { in: ids },
      trangThai: TrangThaiYeuCauDoiHuy.CHO_THANH_TOAN_BU,
    },
    data: { trangThai: TrangThaiYeuCauDoiHuy.TU_CHOI },
  });

  // QA-021: Refund reserved loyalty points for expired holds atomically
  for (const row of locked) {
    if (row.diem_su_dung <= 0) continue;
    const redeemKey = `redeem:${row.ma_dat_ve}`;
    const refundKey = `refund-redeem:${row.ma_dat_ve}`;
    const [redeemed, refunded] = await Promise.all([
      tx.lichSuDiemThuong.findUnique({ where: { maSuKien: redeemKey } }),
      tx.lichSuDiemThuong.findUnique({ where: { maSuKien: refundKey } }),
    ]);
    if (!redeemed || refunded) continue;

    await tx.$executeRaw`SELECT ma_khach_hang FROM khach_hang WHERE ma_khach_hang = ${row.ma_khach_hang}::uuid FOR UPDATE`;
    await tx.khachHang.update({
      where: { maKhachHang: row.ma_khach_hang },
      data: { tongDiem: { increment: row.diem_su_dung } },
    });
    await tx.lichSuDiemThuong.create({
      data: {
        maKhachHang: row.ma_khach_hang,
        maDatVe: row.ma_dat_ve,
        loaiBienDong: LoaiBienDongDiem.DIEU_CHINH_HUY,
        soDiem: row.diem_su_dung,
        maSuKien: refundKey,
      },
    });
  }

  return ids;
}

@Injectable()
export class HoldExpiryCron {
  private readonly logger = new Logger(HoldExpiryCron.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron('*/30 * * * * *')
  async expirePendingHolds() {
    const now = new Date();
    const expiredIds = await this.prisma.$transaction((tx) => expireStaleHoldsInTx(tx, now));
    if (expiredIds.length > 0) {
      this.logger.log(`Expired ${expiredIds.length} pending booking hold(s)`);
    }
    return expiredIds.length;
  }
}
