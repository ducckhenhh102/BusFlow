import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { TrangThaiBaoTri, TrangThaiChuyenXe, TrangThaiXe } from '@prisma/client';
import { PrismaService } from '../../config/db';
import { AuditService } from '../rbac/audit.service';
import { CreateVehicleDto, ReplaceSeatsDto, UpdateVehicleDto } from './fleet.dto';
import { generateSeatMatrix, getVehicleSpec } from './seat-matrix.generator';

@Injectable()
export class FleetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listVehicles() {
    return this.prisma.xe.findMany({ orderBy: { bienSo: 'asc' } });
  }

  async getVehicleSeats(maXe: string) {
    const xe = await this.prisma.xe.findUnique({ where: { maXe } });
    if (!xe) throw new NotFoundException('Không tìm thấy phương tiện');
    return this.prisma.ghe.findMany({
      where: { maXe },
      orderBy: [{ tang: 'asc' }, { hang: 'asc' }, { cot: 'asc' }],
    });
  }

  async createVehicle(dto: CreateVehicleDto, actorId: string) {
    const { soTang, soCho } = getVehicleSpec(dto.loaiXe);
    const matrix = generateSeatMatrix(dto.loaiXe);

    const created = await this.prisma.$transaction(async (tx) => {
      const xe = await tx.xe.create({
        data: {
          bienSo: dto.bienSo,
          loaiXe: dto.loaiXe,
          soTang,
          soCho,
          hanDangKiem: new Date(dto.hanDangKiem),
          taiTrongKhoangHang: dto.taiTrongKhoangHang,
        },
      });
      await tx.ghe.createMany({
        data: matrix.map((s) => ({ ...s, maXe: xe.maXe })),
      });
      return xe;
    });

    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'CREATE_VEHICLE',
      doiTuong: 'Xe',
      maDoiTuong: created.maXe,
      duLieuMoi: created,
    });
    return created;
  }

  async updateVehicle(maXe: string, dto: UpdateVehicleDto, actorId: string) {
    const existing = await this.prisma.xe.findUnique({ where: { maXe } });
    if (!existing) throw new NotFoundException('Không tìm thấy phương tiện');

    if (
      dto.trangThai === TrangThaiXe.NGUNG_VAN_HANH ||
      dto.trangThaiBaoTri === TrangThaiBaoTri.DANG_BAO_TRI
    ) {
      const now = new Date();
      const activeTrips = await this.prisma.chuyenXe.count({
        where: {
          maXe,
          OR: [
            { trangThai: TrangThaiChuyenXe.DANG_CHAY },
            {
              trangThai: { in: [TrangThaiChuyenXe.MO_BAN, TrangThaiChuyenXe.SAN_SANG] },
              gioDenDuKien: { gt: now },
            },
          ],
        },
      });
      if (activeTrips > 0) {
        throw new ConflictException({
          code: 'VEHICLE_IN_ACTIVE_TRIP',
          message: 'Không thể ngưng vận hành hoặc bảo trì xe đang chạy hoặc được gán cho chuyến sắp chạy',
        });
      }
    }

    const updated = await this.prisma.$transaction(async tx => {
      if (dto.trangThaiBaoTri && existing.trangThaiBaoTri !== dto.trangThaiBaoTri) {
        if (dto.trangThaiBaoTri === 'DANG_BAO_TRI') {
          await tx.baoTriXe.create({data:{maXe, nguoiLap:actorId, noiDung:'Bảo trì xe '+existing.bienSo}});
        } else if (existing.trangThaiBaoTri === 'DANG_BAO_TRI') {
          await tx.baoTriXe.updateMany({where:{maXe,dongLuc:null},data:{dongLuc:new Date(),ketQua:dto.trangThaiBaoTri}});
        }
      }
      return tx.xe.update({
      where: { maXe, trangThaiBaoTri: existing.trangThaiBaoTri },
      data: {
        hanDangKiem: dto.hanDangKiem ? new Date(dto.hanDangKiem) : undefined,
        taiTrongKhoangHang: dto.taiTrongKhoangHang,
        trangThai: dto.trangThai,
        trangThaiBaoTri: dto.trangThaiBaoTri,
      },
    });
    });

    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'UPDATE_VEHICLE',
      doiTuong: 'Xe',
      maDoiTuong: maXe,
      duLieuCu: existing,
      duLieuMoi: updated,
    });
    return updated;
  }

  async replaceSeats(maXe: string, dto: ReplaceSeatsDto, actorId: string) {
    const xe = await this.prisma.xe.findUnique({ where: { maXe } });
    if (!xe) throw new NotFoundException('Không tìm thấy phương tiện');

    const maxFloor = Math.max(...dto.seats.map((s) => s.tang));
    if (dto.seats.some((s) => s.tang < 1 || s.tang > 2)) {
      throw new ConflictException({ code: 'INVALID_FLOOR', message: 'Số tầng ghế phải là 1 hoặc 2' });
    }

    const [activeTripCount, seatRefCount] = await Promise.all([
      this.prisma.chuyenXe.count({
        where: {
          maXe,
          trangThai: { in: [TrangThaiChuyenXe.MO_BAN, TrangThaiChuyenXe.SAN_SANG, TrangThaiChuyenXe.DANG_CHAY] },
        },
      }),
      this.prisma.chiTietDatVe.count({ where: { ghe: { maXe } } }),
    ]);
    if (activeTripCount > 0 || seatRefCount > 0) {
      throw new ConflictException({
        code: 'SEAT_MATRIX_LOCKED',
        message: 'Không thể thay thế sơ đồ ghế khi xe đang có chuyến hoạt động hoặc lịch sử đặt vé',
      });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.ghe.deleteMany({ where: { maXe } });
      await tx.ghe.createMany({
        data: dto.seats.map((s) => ({ ...s, maXe })),
      });
      await tx.xe.update({
        where: { maXe },
        data: { soCho: dto.seats.length, soTang: maxFloor },
      });
      return tx.ghe.findMany({
        where: { maXe },
        orderBy: [{ tang: 'asc' }, { hang: 'asc' }, { cot: 'asc' }],
      });
    });

    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'REPLACE_SEAT_MATRIX',
      doiTuong: 'Xe',
      maDoiTuong: maXe,
      duLieuMoi: { count: result.length },
    });
    return result;
  }
}
