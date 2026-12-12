import { Injectable } from '@nestjs/common';
import { LoaiChinhSach, Prisma, TrangThaiChinhSach } from '@prisma/client';
import { PrismaService } from '../../config/db';
import { AuditService } from '../rbac/audit.service';
import { CreatePolicyDto } from './policies.dto';

@Injectable()
export class PoliciesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listPolicies(loaiChinhSach?: LoaiChinhSach) {
    return this.prisma.chinhSachHeThong.findMany({
      where: loaiChinhSach ? { loaiChinhSach } : {},
      orderBy: [{ loaiChinhSach: 'asc' }, { hieuLucTu: 'desc' }],
    });
  }

  async createPolicy(dto: CreatePolicyDto, actorId: string) {
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.chinhSachHeThong.updateMany({
        where: {
          loaiChinhSach: dto.loaiChinhSach,
          trangThai: TrangThaiChinhSach.HIEU_LUC,
        },
        data: {
          trangThai: TrangThaiChinhSach.HET_HIEU_LUC,
          hieuLucDen: new Date(dto.hieuLucTu),
        },
      });

      return tx.chinhSachHeThong.create({
        data: {
          loaiChinhSach: dto.loaiChinhSach,
          maHieu: dto.maHieu,
          cauHinhJson: dto.cauHinhJson as Prisma.InputJsonValue,
          hieuLucTu: new Date(dto.hieuLucTu),
          hieuLucDen: dto.hieuLucDen ? new Date(dto.hieuLucDen) : null,
          trangThai: TrangThaiChinhSach.HIEU_LUC,
          maNguoiBanHanh: actorId,
        },
      });
    });

    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'CREATE_POLICY',
      doiTuong: 'ChinhSachHeThong',
      maDoiTuong: created.maChinhSach,
      duLieuMoi: { maHieu: created.maHieu, loaiChinhSach: created.loaiChinhSach, cauHinhJson: created.cauHinhJson },
    });

    return created;
  }

  async queryAuditLogs(params: { doiTuong?: string; from?: string; to?: string }) {
    const where: Prisma.NhatKyKiemToanWhereInput = {};
    if (params.doiTuong) where.doiTuong = params.doiTuong;
    if (params.from || params.to) {
      where.thoiGian = {
        ...(params.from ? { gte: new Date(params.from) } : {}),
        ...(params.to ? { lte: new Date(params.to) } : {}),
      };
    }

    const items = await this.prisma.nhatKyKiemToan.findMany({
      where,
      include: { nguoiDung: { select: { tenDangNhap: true, vaiTro: true } } },
      orderBy: { thoiGian: 'desc' },
      take: 200,
    });
    return { items, total: items.length };
  }
}
