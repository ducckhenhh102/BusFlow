import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { TrangThaiChiTietDatVe, TrangThaiDatVe } from '@prisma/client';
import { PrismaService } from '../config/db';

@Injectable()
export class HoldExpiryCron {
  private readonly logger = new Logger(HoldExpiryCron.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron('*/30 * * * * *')
  async expirePendingHolds() {
    const now = new Date();
    const expired = await this.prisma.datVe.findMany({
      where: {
        trangThai: TrangThaiDatVe.CHO_THANH_TOAN,
        thoiHanThanhToan: { lt: now },
      },
      select: { maDatVe: true },
    });
    if (expired.length === 0) return 0;

    const ids = expired.map((d) => d.maDatVe);
    await this.prisma.$transaction([
      this.prisma.datVe.updateMany({
        where: { maDatVe: { in: ids } },
        data: { trangThai: TrangThaiDatVe.HET_HAN },
      }),
      this.prisma.chiTietDatVe.updateMany({
        where: { maDatVe: { in: ids } },
        data: { trangThai: TrangThaiChiTietDatVe.HET_HAN },
      }),
    ]);
    this.logger.log(`Expired ${ids.length} pending booking hold(s)`);
    return ids.length;
  }
}
