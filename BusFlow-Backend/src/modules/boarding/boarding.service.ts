import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  KetQuaSoatVe,
  TrangThaiChiTietDatVe,
  TrangThaiChuyenXe,
  TrangThaiDatVe,
  TrangThaiVeXe,
  VaiTro,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../config/db';
import { RabbitMqService } from '../../config/rabbitmq';
import { verifyTicketQr } from '../../lib/qr';
import { JwtPayload } from '../rbac/perms';

@Injectable()
export class BoardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rabbitMq: RabbitMqService,
  ) {}

  private async assertAssignedStaff(maChuyen: string, user: JwtPayload): Promise<string> {
    const nhanVien = await this.prisma.nhanVien.findUnique({ where: { maNguoiDung: user.sub } });
    if (!nhanVien) {
      throw new ForbiddenException('Tài khoản không thuộc nhân sự vận hành chuyến xe');
    }
    if (user.vaiTro === VaiTro.ADMIN) {
      return nhanVien.maNhanVien;
    }
    const assignment = await this.prisma.phanCongChuyenXe.findUnique({
      where: {
        maChuyen_maNhanVien: {
          maChuyen,
          maNhanVien: nhanVien.maNhanVien,
        },
      },
    });
    if (!assignment) {
      throw new ForbiddenException('Nhân viên không được phân công trên chuyến xe này');
    }
    return nhanVien.maNhanVien;
  }

  async getMyTrips(user: JwtPayload) {
    if (user.vaiTro === VaiTro.ADMIN) {
      const trips = await this.prisma.chuyenXe.findMany({
        where: {
          trangThai: {
            in: [TrangThaiChuyenXe.MO_BAN, TrangThaiChuyenXe.SAN_SANG, TrangThaiChuyenXe.DANG_CHAY],
          },
        },
        include: {
          tuyen: true,
          xe: true,
          _count: {
            select: {
              chiTietDatVes: {
                where: {
                  trangThai: {
                    in: [TrangThaiChiTietDatVe.DA_THANH_TOAN, TrangThaiChiTietDatVe.DA_LEN_XE],
                  },
                },
              },
            },
          },
        },
        orderBy: { gioKhoiHanh: 'asc' },
        take: 50,
      });
      return trips.map(({ _count, ...chuyen }) => ({
        nhiemVu: 'ADMIN',
        soVeDaBan: _count.chiTietDatVes,
        ...chuyen,
      }));
    }

    const nhanVien = await this.prisma.nhanVien.findUnique({ where: { maNguoiDung: user.sub } });
    if (!nhanVien) return [];
    const assignments = await this.prisma.phanCongChuyenXe.findMany({
      where: { maNhanVien: nhanVien.maNhanVien },
      include: {
        chuyen: {
          include: {
            tuyen: true,
            xe: true,
          },
        },
      },
      orderBy: { chuyen: { gioKhoiHanh: 'asc' } },
    });
    return assignments.map((a) => ({
      nhiemVu: a.nhiemVu,
      ...a.chuyen,
    }));
  }

  async getManifest(maChuyen: string, user: JwtPayload) {
    await this.assertAssignedStaff(maChuyen, user);
    const trip = await this.prisma.chuyenXe.findUnique({
      where: { maChuyen },
      include: {
        tuyen: true,
        xe: true,
        chiTietDatVes: {
          where: {
            trangThai: { in: [TrangThaiChiTietDatVe.DA_THANH_TOAN, TrangThaiChiTietDatVe.DA_LEN_XE] },
          },
          include: {
            ghe: true,
            tramLen: true,
            tramXuong: true,
            veXe: true,
            datVe: { include: { khachHang: true } },
          },
          orderBy: [{ thuTuLen: 'asc' }, { ghe: { soGhe: 'asc' } }],
        },
      },
    });
    if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe');

    const passengers = trip.chiTietDatVes.map((ct) => ({
      maVe: ct.veXe?.maVe ?? null,
      maQr: ct.veXe?.maQr ?? null,
      soGhe: ct.ghe.soGhe,
      hoTen: ct.datVe.khachHang.hoTen,
      soDienThoai: ct.datVe.khachHang.soDienThoai,
      maTramLen: ct.maTramLen,
      tramLen: ct.tramLen.tenTram,
      maTramXuong: ct.maTramXuong,
      tramXuong: ct.tramXuong.tenTram,
      trangThai: ct.veXe?.trangThai ?? ct.trangThai,
    }));

    return {
      maChuyen: trip.maChuyen,
      trangThai: trip.trangThai,
      tongHanhKhach: passengers.length,
      daLenXe: passengers.filter((p) => p.trangThai === TrangThaiVeXe.DA_LEN_XE).length,
      passengers,
    };
  }

  async scanQr(maChuyen: string, maQR: string, user: JwtPayload) {
    const maNhanVien = await this.assertAssignedStaff(maChuyen, user);

    const ve = await this.prisma.veXe.findUnique({
      where: { maQr: maQR },
      include: {
        chiTiet: {
          include: {
            ghe: true,
            tramLen: true,
            tramXuong: true,
            chuyen: { include: { tuyen: true } },
            datVe: { include: { khachHang: true } },
          },
        },
      },
    });

    if (!ve || !verifyTicketQr(maQR, ve.chiTiet.maChuyen).valid) {
      await this.prisma.nhatKySoatVe.create({
        data: {
          maVe: null,
          maChuyen,
          maNhanVien,
          maQrNhap: maQR,
          ketQua: KetQuaSoatVe.KHONG_HOP_LE,
        },
      });
      return {
        ketQua: KetQuaSoatVe.KHONG_HOP_LE,
        message: 'Mã QR không hợp lệ hoặc không tồn tại',
      };
    }

    const baseInfo = {
      maVe: ve.maVe,
      soGhe: ve.chiTiet.ghe.soGhe,
      hoTen: ve.chiTiet.datVe.khachHang.hoTen,
      tramLen: ve.chiTiet.tramLen.tenTram,
      tramXuong: ve.chiTiet.tramXuong.tenTram,
    };

    if (ve.chiTiet.maChuyen !== maChuyen) {
      await this.prisma.nhatKySoatVe.create({
        data: {
          maVe: ve.maVe,
          maChuyen,
          maNhanVien,
          maQrNhap: maQR,
          ketQua: KetQuaSoatVe.SAI_CHUYEN,
        },
      });
      return {
        ketQua: KetQuaSoatVe.SAI_CHUYEN,
        message: 'Vé thuộc chuyến xe khác',
        ve: {
          ...baseInfo,
          maChuyenVe: ve.chiTiet.maChuyen,
          maTuyenCode: ve.chiTiet.chuyen?.tuyen?.maTuyenCode ?? null,
          gioKhoiHanh: ve.chiTiet.chuyen?.gioKhoiHanh?.toISOString() ?? null,
        },
      };
    }

    if (ve.chiTiet.datVe.trangThai === TrangThaiDatVe.CHO_THANH_TOAN) {
      await this.prisma.nhatKySoatVe.create({
        data: {
          maVe: ve.maVe,
          maChuyen,
          maNhanVien,
          maQrNhap: maQR,
          ketQua: KetQuaSoatVe.CHUA_THANH_TOAN,
        },
      });
      return {
        ketQua: KetQuaSoatVe.CHUA_THANH_TOAN,
        message: 'Vé chưa được thanh toán',
        ve: baseInfo,
      };
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.$queryRaw<Array<{ ma_ve: string }>>`
        UPDATE ve_xe
        SET trang_thai = 'DA_LEN_XE'
        WHERE ma_ve = ${ve.maVe}::uuid AND trang_thai = 'HIEU_LUC'
        RETURNING ma_ve
      `;

      if (updated.length === 1) {
        await tx.chiTietDatVe.update({
          where: { maChiTiet: ve.maChiTiet },
          data: { trangThai: TrangThaiChiTietDatVe.DA_LEN_XE },
        });
        await tx.nhatKySoatVe.create({
          data: {
            maVe: ve.maVe,
            maChuyen,
            maNhanVien,
            maQrNhap: maQR,
            ketQua: KetQuaSoatVe.HOP_LE,
          },
        });
        return {
          ketQua: KetQuaSoatVe.HOP_LE,
          message: 'Vé hợp lệ — mời hành khách lên xe',
          ve: baseInfo,
        };
      }

      const fresh = await tx.veXe.findUniqueOrThrow({ where: { maVe: ve.maVe } });
      if (fresh.trangThai === TrangThaiVeXe.DA_LEN_XE) {
        const firstScan = await tx.nhatKySoatVe.findFirst({
          where: { maVe: ve.maVe, ketQua: KetQuaSoatVe.HOP_LE },
          orderBy: { thoiGianQuet: 'asc' },
        });
        await tx.nhatKySoatVe.create({
          data: {
            maVe: ve.maVe,
            maChuyen,
            maNhanVien,
            maQrNhap: maQR,
            ketQua: KetQuaSoatVe.DA_SU_DUNG,
          },
        });
        return {
          ketQua: KetQuaSoatVe.DA_SU_DUNG,
          message: 'Vé đã được sử dụng trước đó',
          ve: {
            ...baseInfo,
            daQuetLuc: firstScan?.thoiGianQuet?.toISOString() ?? null,
          },
        };
      }

      await tx.nhatKySoatVe.create({
        data: {
          maVe: ve.maVe,
          maChuyen,
          maNhanVien,
          maQrNhap: maQR,
          ketQua: KetQuaSoatVe.DA_HUY,
        },
      });
      return {
        ketQua: KetQuaSoatVe.DA_HUY,
        message: 'Vé đã bị hủy hoặc đã đổi chuyến',
        ve: baseInfo,
      };
    });
  }

  async departTrip(maChuyen: string, user: JwtPayload) {
    await this.assertAssignedStaff(maChuyen, user);
    const trip = await this.prisma.chuyenXe.findUnique({ where: { maChuyen } });
    if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe');
    if (trip.trangThai !== TrangThaiChuyenXe.SAN_SANG && trip.trangThai !== TrangThaiChuyenXe.MO_BAN) {
      throw new ConflictException('Chuyến xe không ở trạng thái sẵn sàng khởi hành');
    }
    return this.prisma.chuyenXe.update({
      where: { maChuyen },
      data: {
        trangThai: TrangThaiChuyenXe.DANG_CHAY,
        gioDiThucTe: new Date(),
      },
    });
  }

  async completeTrip(maChuyen: string, user: JwtPayload) {
    await this.assertAssignedStaff(maChuyen, user);
    const trip = await this.prisma.chuyenXe.findUnique({ where: { maChuyen } });
    if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe');
    if (trip.trangThai !== TrangThaiChuyenXe.DANG_CHAY) {
      throw new ConflictException('Chỉ có thể hoàn thành chuyến đang chạy');
    }
    const updated = await this.prisma.chuyenXe.update({
      where: { maChuyen },
      data: {
        trangThai: TrangThaiChuyenXe.HOAN_THANH,
        gioDenThucTe: new Date(),
      },
    });
    await this.rabbitMq
      .publish('trip.completed', {
        eventId: randomUUID(),
        maChuyen,
        gioDenThucTe: updated.gioDenThucTe?.toISOString(),
      })
      .catch(() => undefined);
    return updated;
  }
}
