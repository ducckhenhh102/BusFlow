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

  async suggestForTrip(maChuyen: string) {
    const now = new Date();
    const trip = await this.prismaRead.chuyenXe.findUnique({
      where: { maChuyen },
      include: {
        tuyen: true,
        xe: true,
        chiTietDatVes: {
          where: {
            OR: [
              { trangThai: { in: ['DA_THANH_TOAN', 'DA_LEN_XE'] } },
              {
                trangThai: 'CHO_THANH_TOAN',
                datVe: {
                  trangThai: 'CHO_THANH_TOAN',
                  thoiHanThanhToan: { gte: now },
                },
              },
            ],
          },
          select: { maGhe: true, datVe: { select: { thoiGianDat: true } } },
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

    const soldSeats = new Set(trip.chiTietDatVes.map((c) => c.maGhe)).size;
    const occupancyRate = trip.xe.soCho > 0 ? (soldSeats / trip.xe.soCho) * 100 : 0;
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

      const clamped = Math.min(
        Number(prop.chuyen.tuyen.giaToiDa),
        Math.max(Number(prop.chuyen.tuyen.giaToiThieu), Number(prop.giaDeXuat)),
      );

      const approved = await tx.deXuatGia.update({
        where: { maDeXuat },
        data: {
          trangThai: TrangThaiDeXuatGia.DA_DUYET,
          maNguoiDuyet: actorId,
          thoiGianDuyet: new Date(),
        },
      });

      await tx.chuyenXe.update({
        where: { maChuyen: prop.maChuyen },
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
      where: { maDeXuat },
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
