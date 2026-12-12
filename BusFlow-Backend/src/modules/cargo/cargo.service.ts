import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TrangThaiChuyenXe, TrangThaiHangKyGui } from '@prisma/client';
import { randomBytes, randomUUID } from 'crypto';
import { PrismaService } from '../../config/db';
import { CreateCargoDto, CreateSurchargeDto, UpdateCargoStatusDto } from './cargo.dto';

@Injectable()
export class CargoService {
  constructor(private readonly prisma: PrismaService) {}

  async createCargo(dto: CreateCargoDto) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT ma_chuyen, ma_xe FROM chuyen_xe WHERE ma_chuyen = ${dto.maChuyen}::uuid FOR UPDATE`;

      const trip = await tx.chuyenXe.findUnique({
        where: { maChuyen: dto.maChuyen },
        include: { tuyen: true, xe: true },
      });
      if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe');
      if (trip.trangThai === TrangThaiChuyenXe.DA_HUY || trip.trangThai === TrangThaiChuyenXe.HOAN_THANH) {
        throw new ConflictException('Chuyến xe không còn nhận hàng ký gửi');
      }

      const activeCargo = await tx.hangKyGui.aggregate({
        where: {
          maChuyen: dto.maChuyen,
          trangThai: { not: TrangThaiHangKyGui.DA_HUY },
        },
        _sum: { khoiLuong: true },
      });
      const currentWeight = Number(activeCargo._sum.khoiLuong ?? 0);
      const maxWeight = Number(trip.xe.taiTrongKhoangHang);

      if (currentWeight + dto.khoiLuong > maxWeight) {
        const nextTrips = await tx.chuyenXe.findMany({
          where: {
            maTuyen: trip.maTuyen,
            maChuyen: { not: trip.maChuyen },
            gioKhoiHanh: { gt: trip.gioKhoiHanh },
            trangThai: { in: [TrangThaiChuyenXe.MO_BAN, TrangThaiChuyenXe.SAN_SANG] },
          },
          include: {
            xe: true,
            hangKyGuis: {
              where: { trangThai: { not: TrangThaiHangKyGui.DA_HUY } },
              select: { khoiLuong: true },
            },
          },
          orderBy: { gioKhoiHanh: 'asc' },
          take: 10,
        });

        const suggestedTrips = nextTrips
          .map((t) => {
            const used = t.hangKyGuis.reduce((s, h) => s + Number(h.khoiLuong), 0);
            const remainingKg = Number(t.xe.taiTrongKhoangHang) - used;
            return {
              maChuyen: t.maChuyen,
              gioKhoiHanh: t.gioKhoiHanh,
              bienSo: t.xe.bienSo,
              remainingKg,
            };
          })
          .filter((t) => t.remainingKg >= dto.khoiLuong)
          .slice(0, 3);

        throw new ConflictException({
          code: 'CARGO_CAPACITY_EXCEEDED',
          message: `Vượt quá tải trọng khoang hàng (${currentWeight + dto.khoiLuong}kg / ${maxWeight}kg)`,
          remainingKg: Math.max(0, maxWeight - currentWeight),
          suggestedTrips,
        });
      }

      const phiCuoc = Math.max(20000, Math.round((dto.khoiLuong * trip.tuyen.cuLy * 25) / 1000) * 1000);
      const maVanDonQr = `BFC.${randomUUID().slice(0, 8)}.${randomBytes(4).toString('hex').toUpperCase()}`;

      return tx.hangKyGui.create({
        data: {
          maChuyen: dto.maChuyen,
          maDatVe: dto.maDatVe ?? null,
          maVanDonQr,
          nguoiGui: dto.nguoiGui,
          sdtNguoiGui: dto.sdtNguoiGui,
          nguoiNhan: dto.nguoiNhan,
          sdtNguoiNhan: dto.sdtNguoiNhan,
          khoiLuong: dto.khoiLuong,
          phiCuoc,
          trangThai: TrangThaiHangKyGui.DA_TIEP_NHAN,
        },
      });
    });
  }

  async updateCargoStatus(maHang: string, dto: UpdateCargoStatusDto) {
    const existing = await this.prisma.hangKyGui.findUnique({ where: { maHang } });
    if (!existing) throw new NotFoundException('Không tìm thấy đơn hàng ký gửi');
    return this.prisma.hangKyGui.update({
      where: { maHang },
      data: { trangThai: dto.trangThai },
    });
  }

  async listCargo(maChuyen?: string) {
    return this.prisma.hangKyGui.findMany({
      where: maChuyen ? { maChuyen } : {},
      include: { chuyen: { include: { tuyen: true, xe: true } } },
      orderBy: { thoiGianTiepNhan: 'desc' },
      take: 100,
    });
  }

  async createSurcharge(dto: CreateSurchargeDto, userId: string) {
    const nv = await this.prisma.nhanVien.findUnique({ where: { maNguoiDung: userId } });
    if (!nv) throw new ForbiddenException('Không tìm thấy hồ sơ nhân viên lập phụ thu');

    return this.prisma.phuThuPhat.create({
      data: {
        maChuyen: dto.maChuyen,
        maNhanVien: nv.maNhanVien,
        maVe: dto.maVe ?? null,
        loai: dto.loai,
        lyDo: dto.lyDo,
        soTien: dto.soTien,
      },
    });
  }

  async listSurcharges(maChuyen?: string) {
    return this.prisma.phuThuPhat.findMany({
      where: maChuyen ? { maChuyen } : {},
      include: { nhanVien: true, chuyen: { include: { tuyen: true } } },
      orderBy: { thoiGianLap: 'desc' },
      take: 100,
    });
  }
}
