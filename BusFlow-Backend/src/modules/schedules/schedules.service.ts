import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  HangBangLai,
  LoaiChinhSach,
  LoaiXe,
  NhiemVuChuyen,
  TrangThaiBaoTri,
  TrangThaiChuyenXe,
  TrangThaiNhanSu,
  TrangThaiXe,
} from '@prisma/client';
import { PrismaService } from '../../config/db';
import { AuditService } from '../rbac/audit.service';
import { RoutesService } from '../routes/routes.service';
import {
  AssignCrewDto,
  CreateRecurringScheduleDto,
  CreateScheduleDto,
  SwapVehicleDto,
  UpdateScheduleStatusDto,
} from './schedules.dto';

@Injectable()
export class SchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly routesService: RoutesService,
    private readonly audit: AuditService,
  ) {}

  private isLicenseValidForVehicle(hang: HangBangLai | null, loaiXe: LoaiXe): boolean {
    if (!hang) return false;
    if (loaiXe === LoaiXe.GHE_NGOI_29 || loaiXe === LoaiXe.LIMOUSINE_29) {
      return hang === HangBangLai.D || hang === HangBangLai.E;
    }
    return hang === HangBangLai.E;
  }

  private async getMinRestHours(): Promise<number> {
    const policy = await this.prisma.chinhSachHeThong.findFirst({
      where: { loaiChinhSach: LoaiChinhSach.NGHI_TAI_XE, trangThai: 'HIEU_LUC' },
      orderBy: { hieuLucTu: 'desc' },
    });
    const cfg = policy?.cauHinhJson as { minRestHours?: number } | undefined;
    return cfg?.minRestHours ?? 4;
  }

  private async assertVehicleAvailable(
    maXe: string,
    start: Date,
    end: Date,
    excludeMaChuyen?: string,
  ) {
    const xe = await this.prisma.xe.findUnique({ where: { maXe } });
    if (!xe) throw new NotFoundException('Không tìm thấy phương tiện');
    if (xe.trangThai !== TrangThaiXe.SAN_SANG || xe.trangThaiBaoTri !== TrangThaiBaoTri.BINH_THUONG) {
      throw new ConflictException({
        code: 'VEHICLE_NOT_READY',
        message: 'Phương tiện không ở trạng thái sẵn sàng hoặc đang bảo trì',
      });
    }
    const tripDay = new Date(start.toISOString().slice(0, 10));
    if (xe.hanDangKiem < tripDay) {
      throw new ConflictException({
        code: 'VEHICLE_INSPECTION_EXPIRED',
        message: 'Phương tiện đã hết hạn đăng kiểm tại ngày khởi hành',
      });
    }

    const overlap = await this.prisma.chuyenXe.findFirst({
      where: {
        maXe,
        maChuyen: excludeMaChuyen ? { not: excludeMaChuyen } : undefined,
        trangThai: { not: TrangThaiChuyenXe.DA_HUY },
        gioKhoiHanh: { lt: end },
        gioDenDuKien: { gt: start },
      },
    });
    if (overlap) {
      throw new ConflictException({
        code: 'VEHICLE_SCHEDULE_CONFLICT',
        message: 'Phương tiện bị trùng khung giờ với chuyến xe khác',
      });
    }
    return xe;
  }

  async listSchedules() {
    return this.prisma.chuyenXe.findMany({
      include: {
        tuyen: true,
        xe: true,
        phanCongs: { include: { nhanVien: true } },
      },
      orderBy: { gioKhoiHanh: 'asc' },
    });
  }

  async createSchedule(dto: CreateScheduleDto, actorId: string) {
    const stops = await this.routesService.getRouteStops(dto.maTuyen);
    if (stops.length < 2) {
      throw new BadRequestException('Tuyến đường phải có ít nhất 2 trạm dừng');
    }
    const route = await this.prisma.tuyenDuong.findUniqueOrThrow({ where: { maTuyen: dto.maTuyen } });
    if (dto.giaVeCoBan < Number(route.giaToiThieu) || dto.giaVeCoBan > Number(route.giaToiDa)) {
      throw new BadRequestException('Giá vé cơ bản phải nằm trong khung giá [giaToiThieu, giaToiDa] của tuyến');
    }

    const start = new Date(dto.gioKhoiHanh);
    const totalMinutes = stops[stops.length - 1].thoiGianDuKienPhut;
    const end = dto.gioDenDuKien ? new Date(dto.gioDenDuKien) : new Date(start.getTime() + totalMinutes * 60000);
    if (end <= start) {
      throw new BadRequestException('gioDenDuKien phải lớn hơn gioKhoiHanh');
    }

    await this.assertVehicleAvailable(dto.maXe, start, end);

    const created = await this.prisma.chuyenXe.create({
      data: {
        maTuyen: dto.maTuyen,
        maXe: dto.maXe,
        gioKhoiHanh: start,
        gioDenDuKien: end,
        giaVeCoBan: dto.giaVeCoBan,
        congDon: dto.congDon ?? null,
        trangThai: dto.trangThai ?? TrangThaiChuyenXe.MO_BAN,
      },
    });

    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'CREATE_SCHEDULE',
      doiTuong: 'ChuyenXe',
      maDoiTuong: created.maChuyen,
      duLieuMoi: created,
    });
    return created;
  }

  async createRecurring(dto: CreateRecurringScheduleDto, actorId: string) {
    const created = [];
    const base = new Date(dto.startDate);
    for (let offset = 0; offset < dto.repeatDays; offset += dto.intervalDays) {
      const start = new Date(base.getTime() + offset * 24 * 3600 * 1000);
      created.push(
        await this.createSchedule(
          {
            maTuyen: dto.maTuyen,
            maXe: dto.maXe,
            gioKhoiHanh: start.toISOString(),
            giaVeCoBan: dto.giaVeCoBan,
            congDon: dto.congDon,
          },
          actorId,
        ),
      );
    }
    return created;
  }

  async assertCrewEligible(maChuyen: string, maNhanVien: string, nhiemVu: NhiemVuChuyen): Promise<void> {
    const chuyen = await this.prisma.chuyenXe.findUnique({
      where: { maChuyen },
      include: { xe: true },
    });
    if (!chuyen) throw new NotFoundException('Không tìm thấy chuyến xe');

    const nv = await this.prisma.nhanVien.findUnique({ where: { maNhanVien } });
    if (!nv || nv.trangThaiNhanSu !== TrangThaiNhanSu.DANG_LAM_VIEC) {
      throw new ConflictException({
        code: 'CREW_UNAVAILABLE',
        message: 'Nhân viên không ở trạng thái đang làm việc',
      });
    }

    if (nhiemVu === NhiemVuChuyen.TAI_XE_CHINH || nhiemVu === NhiemVuChuyen.TAI_XE_PHU) {
      if (!this.isLicenseValidForVehicle(nv.hangBangLai, chuyen.xe.loaiXe)) {
        throw new ConflictException({
          code: 'DRIVER_LICENSE_INCOMPATIBLE',
          message: `Hạng bằng lái (${nv.hangBangLai ?? 'chưa có'}) không phù hợp loại xe ${chuyen.xe.loaiXe}`,
        });
      }
      const tripDay = new Date(chuyen.gioKhoiHanh.toISOString().slice(0, 10));
      if (!nv.ngayHetHanBang || nv.ngayHetHanBang < tripDay) {
        throw new ConflictException({
          code: 'DRIVER_LICENSE_EXPIRED',
          message: 'Giấy phép lái xe đã hết hạn tại ngày khởi hành',
        });
      }
    }

    const minRestHours = await this.getMinRestHours();
    const restMs = minRestHours * 3600 * 1000;
    const windowStart = new Date(chuyen.gioKhoiHanh.getTime() - restMs);
    const windowEnd = new Date(chuyen.gioDenDuKien.getTime() + restMs);

    const conflictingAssignment = await this.prisma.phanCongChuyenXe.findFirst({
      where: {
        maNhanVien,
        maChuyen: { not: maChuyen },
        chuyen: {
          trangThai: { not: TrangThaiChuyenXe.DA_HUY },
          gioKhoiHanh: { lt: windowEnd },
          gioDenDuKien: { gt: windowStart },
        },
      },
    });
    if (conflictingAssignment) {
      throw new ConflictException({
        code: 'CREW_REST_OR_SCHEDULE_CONFLICT',
        message: `Nhân sự trùng lịch hoặc chưa đủ thời gian nghỉ tối thiểu ${minRestHours} giờ giữa hai chuyến`,
      });
    }
  }

  async assignCrew(maChuyen: string, dto: AssignCrewDto, actorId: string) {
    for (const item of dto.assignments) {
      await this.assertCrewEligible(maChuyen, item.maNhanVien, item.nhiemVu);
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.phanCongChuyenXe.deleteMany({ where: { maChuyen } });
      await tx.phanCongChuyenXe.createMany({
        data: dto.assignments.map((a) => ({
          maChuyen,
          maNhanVien: a.maNhanVien,
          nhiemVu: a.nhiemVu,
        })),
      });
      return tx.phanCongChuyenXe.findMany({
        where: { maChuyen },
        include: { nhanVien: true },
      });
    });

    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'ASSIGN_CREW',
      doiTuong: 'ChuyenXe',
      maDoiTuong: maChuyen,
      duLieuMoi: dto.assignments,
    });
    return result;
  }

  async updateStatus(maChuyen: string, dto: UpdateScheduleStatusDto, actorId: string) {
    const existing = await this.prisma.chuyenXe.findUnique({
      where: { maChuyen },
      include: { phanCongs: true },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy chuyến xe');

    if (dto.trangThai === TrangThaiChuyenXe.SAN_SANG) {
      const hasMainDriver = existing.phanCongs.some((p) => p.nhiemVu === NhiemVuChuyen.TAI_XE_CHINH);
      if (!hasMainDriver) {
        throw new ConflictException({
          code: 'MISSING_MAIN_DRIVER',
          message: 'Chuyến xe phải có ít nhất 1 TAI_XE_CHINH trước khi chuyển sang SAN_SANG',
        });
      }
    }

    const updated = await this.prisma.chuyenXe.update({
      where: { maChuyen },
      data: { trangThai: dto.trangThai },
    });
    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'UPDATE_SCHEDULE_STATUS',
      doiTuong: 'ChuyenXe',
      maDoiTuong: maChuyen,
      duLieuCu: { trangThai: existing.trangThai },
      duLieuMoi: { trangThai: dto.trangThai },
    });
    return updated;
  }

  async swapVehicle(maChuyen: string, dto: SwapVehicleDto, actorId: string) {
    const chuyen = await this.prisma.chuyenXe.findUnique({
      where: { maChuyen },
      include: { xe: true },
    });
    if (!chuyen) throw new NotFoundException('Không tìm thấy chuyến xe');
    if (chuyen.maXe === dto.maXeMoi) {
      throw new BadRequestException('Xe mới phải khác xe hiện tại');
    }

    const newXe = await this.assertVehicleAvailable(dto.maXeMoi, chuyen.gioKhoiHanh, chuyen.gioDenDuKien, maChuyen);

    const activeDetails = await this.prisma.chiTietDatVe.findMany({
      where: {
        maChuyen,
        trangThai: { in: ['CHO_THANH_TOAN', 'DA_THANH_TOAN', 'DA_LEN_XE'] },
      },
      include: { ghe: true },
    });

    if (activeDetails.length > 0 && newXe.loaiXe !== chuyen.xe.loaiXe) {
      throw new ConflictException({
        code: 'INCOMPATIBLE_VEHICLE_TYPE',
        message: 'Không thể đổi sang loại xe khác khi chuyến đã có vé hiệu lực',
      });
    }

    const newSeats = await this.prisma.ghe.findMany({ where: { maXe: dto.maXeMoi } });
    const newSeatByCode = new Map(newSeats.map((s) => [s.soGhe, s.maGhe]));

    const remappedSeats = await this.prisma.$transaction(async (tx) => {
      let count = 0;
      for (const detail of activeDetails) {
        const targetSeatId = newSeatByCode.get(detail.ghe.soGhe);
        if (!targetSeatId) {
          throw new ConflictException({
            code: 'SEAT_CODE_MISMATCH',
            message: `Xe thay thế thiếu mã ghế ${detail.ghe.soGhe}`,
          });
        }
        await tx.chiTietDatVe.update({
          where: { maChiTiet: detail.maChiTiet },
          data: { maGhe: targetSeatId },
        });
        count++;
      }
      await tx.chuyenXe.update({
        where: { maChuyen },
        data: { maXe: dto.maXeMoi },
      });
      return count;
    });

    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'SWAP_VEHICLE',
      doiTuong: 'ChuyenXe',
      maDoiTuong: maChuyen,
      duLieuCu: { maXe: chuyen.maXe },
      duLieuMoi: { maXe: dto.maXeMoi, lyDo: dto.lyDo, remappedSeats },
    });

    return { maChuyen, maXeCu: chuyen.maXe, maXeMoi: dto.maXeMoi, remappedSeats };
  }

  async getSurgeSuggestions() {
    const policy = await this.prisma.chinhSachHeThong.findFirst({
      where: { loaiChinhSach: LoaiChinhSach.TANG_CUONG_XE, trangThai: 'HIEU_LUC' },
    });
    const threshold =
      (policy?.cauHinhJson as { occupancyThresholdPercent?: number } | undefined)?.occupancyThresholdPercent ?? 85;

    const upcomingTrips = await this.prisma.chuyenXe.findMany({
      where: {
        gioKhoiHanh: { gt: new Date() },
        trangThai: { in: [TrangThaiChuyenXe.MO_BAN, TrangThaiChuyenXe.SAN_SANG] },
      },
      include: {
        tuyen: true,
        xe: true,
        chiTietDatVes: {
          where: { trangThai: { in: ['CHO_THANH_TOAN', 'DA_THANH_TOAN', 'DA_LEN_XE'] } },
          select: { maGhe: true },
        },
      },
    });

    return upcomingTrips
      .map((t) => {
        const occupiedSeats = new Set(t.chiTietDatVes.map((d) => d.maGhe)).size;
        const occupancyPercent = Math.round((occupiedSeats / t.xe.soCho) * 100);
        return {
          maChuyen: t.maChuyen,
          maTuyenCode: t.tuyen.maTuyenCode,
          gioKhoiHanh: t.gioKhoiHanh,
          occupiedSeats,
          totalSeats: t.xe.soCho,
          occupancyPercent,
        };
      })
      .filter((x) => x.occupancyPercent >= threshold);
  }
}
