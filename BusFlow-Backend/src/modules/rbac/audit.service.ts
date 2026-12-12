import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../config/db';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: {
    maNguoiDung?: string;
    hanhDong: string;
    doiTuong: string;
    maDoiTuong: string;
    duLieuCu?: unknown;
    duLieuMoi?: unknown;
  }): Promise<void> {
    await this.prisma.nhatKyKiemToan.create({
      data: {
        maNguoiDung: input.maNguoiDung ?? null,
        hanhDong: input.hanhDong,
        doiTuong: input.doiTuong,
        maDoiTuong: input.maDoiTuong,
        duLieuCu: input.duLieuCu !== undefined ? (input.duLieuCu as Prisma.InputJsonValue) : undefined,
        duLieuMoi: input.duLieuMoi !== undefined ? (input.duLieuMoi as Prisma.InputJsonValue) : undefined,
      },
    });
  }
}
