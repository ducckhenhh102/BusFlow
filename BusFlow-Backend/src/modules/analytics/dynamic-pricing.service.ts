import { usage } from '../analytics/occupancy';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { TrangThaiChuyenXe, TrangThaiDeXuatGia } from '@prisma/client';
import { PrismaReadService, PrismaService } from '../../config/db';
import { computeSuggestedFare } from './dynamic-pricing.engine';

@Injectable()
export class DynamicPricingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly prismaRead: PrismaReadService,
  ) {}

  async suggestForTrip(maChuyen: string, nguoiLap: string) {
    const trip = await this.prismaRead.chuyenXe.findUnique({
      where: { maChuyen },
      include: {
        tuyen: { include: { tuyenTrams: true } },
        xe: true,
        chiTietDatVes: {
          where: { trangThai: { in: ['DA_THANH_TOAN', 'DA_LEN_XE'] } },
          select: { thuTuLen: true, thuTuXuong: true, maGhe: true, datVe: { select: { thoiGianDat: true } } },
        },
      },
    });
    if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe');

    const historicalCompletedTrips = await this.prismaRead.chuyenXe.count({
      where: {
        maTuyen: trip.maTuyen,
        trangThai: TrangThaiChuyenXe.HOAN_THANH,
      },
    });

    const load = usage(trip.tuyen, trip.xe.soCho, trip.chiTietDatVes);
    if (!load) return { created: false as const, body: {
      status: 'DU_LIEU_KHONG_DU_TIN_CAY' as const, persisted: false,
      suggestedPrice: Number(trip.giaVeCoBan), reason: 'Cần kiểm tra cự ly và dữ liệu ghế theo chặng',
    }};
    const occupancyRate = load.percent;
    const oneHourAgo = Date.now() - 3600 * 1000;
    const recentSales = trip.chiTietDatVes.filter((c) => c.datVe.thoiGianDat.getTime() >= oneHourAgo).length;
    const hoursToDeparture = Math.max(0, (trip.gioKhoiHanh.getTime() - Date.now()) / 3600000);

    const calc = computeSuggestedFare({
      currentPrice: Number(trip.giaVeCoBan),
      minPrice: Number(trip.tuyen.giaToiThieu),
      maxPrice: Number(trip.tuyen.giaToiDa),
      occupancyRate,
      bookingVelocityPerHour: recentSales,
      hoursToDeparture,
      historicalCompletedTrips,
    });

    if (!calc.persisted) {
      return {
        created: false as const,
        body: calc,
      };
    }

    const proposal = await this.prisma.deXuatGia.create({
      data: {
        nguoiLap,
        maChuyen: trip.maChuyen,
        giaHienTai: trip.giaVeCoBan,
        giaDeXuat: calc.suggestedPrice,
        tyLeLapDay: Math.round(occupancyRate * 100) / 100,
        tocDoBan: recentSales,
        lyDoDeXuat: calc.reason,
        trangThai: TrangThaiDeXuatGia.CHO_DUYET,
      },
    });

    return {
      created: true as const,
      body: proposal,
    };
  }

  async listProposals() {
    return this.prismaRead.deXuatGia.findMany({
      include: { chuyen: { include: { tuyen: true, xe: true } } },
      orderBy: { thoiGianTao: 'desc' },
      take: 100,
    });
  }

  async approveProposal(maDeXuat: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const prop = await tx.deXuatGia.findUnique({
        where: { maDeXuat },
        include: { chuyen: { include: { tuyen: true } } },
      });
      if (!prop) throw new NotFoundException('Không tìm thấy đề xuất giá');
      if (prop.trangThai !== TrangThaiDeXuatGia.CHO_DUYET) {
        throw new ConflictException('Đề xuất giá không ở trạng thái chờ duyệt');
      }

      if (prop.nguoiLap === actorId) throw new ConflictException('Không được tự phê duyệt đề xuất giá');
      if (!prop.giaHienTai.equals(prop.chuyen.giaVeCoBan)) throw new ConflictException('Giá đã thay đổi, cần đề xuất lại');

      const clamped = Math.min(
        Number(prop.chuyen.tuyen.giaToiDa),
        Math.max(Number(prop.chuyen.tuyen.giaToiThieu), Number(prop.giaDeXuat)),
      );

      const approved = await tx.deXuatGia.update({
        where: { maDeXuat, trangThai: TrangThaiDeXuatGia.CHO_DUYET },
        data: {
          trangThai: TrangThaiDeXuatGia.DA_DUYET,
          maNguoiDuyet: actorId,
          thoiGianDuyet: new Date(),
        },
      });

      await tx.chuyenXe.update({
        where: { maChuyen: prop.maChuyen, giaVeCoBan: prop.giaHienTai },
        data: { giaVeCoBan: clamped },
      });

      await tx.nhatKyKiemToan.create({
        data: {
          maNguoiDung: actorId,
          hanhDong: 'APPROVE_DYNAMIC_PRICE',
          doiTuong: 'DeXuatGia',
          maDoiTuong: maDeXuat,
          duLieuCu: { giaVeCoBan: Number(prop.giaHienTai) },
          duLieuMoi: { giaVeCoBan: clamped, maChuyen: prop.maChuyen },
        },
      });

      return approved;
    });
  }

  async rejectProposal(maDeXuat: string, lyDoTuChoi: string, actorId: string) {
    const prop = await this.prisma.deXuatGia.findUnique({ where: { maDeXuat } });
    if (!prop) throw new NotFoundException('Không tìm thấy đề xuất giá');
    if (prop.trangThai !== TrangThaiDeXuatGia.CHO_DUYET) {
      throw new ConflictException('Đề xuất giá không ở trạng thái chờ duyệt');
    }

    const rejected = await this.prisma.deXuatGia.update({
      where: { maDeXuat, trangThai: TrangThaiDeXuatGia.CHO_DUYET },
      data: {
        trangThai: TrangThaiDeXuatGia.TU_CHOI,
        lyDoTuChoi,
        maNguoiDuyet: actorId,
        thoiGianDuyet: new Date(),
      },
    });

    await this.prisma.nhatKyKiemToan.create({
      data: {
        maNguoiDung: actorId,
        hanhDong: 'REJECT_DYNAMIC_PRICE',
        doiTuong: 'DeXuatGia',
        maDoiTuong: maDeXuat,
        duLieuMoi: { lyDoTuChoi },
      },
    });
    return rejected;
  }
}
