import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ChucVu,
  HangBangLai,
  LoaiChinhSach,
  LoaiHoanTien,
  LoaiXe,
  NhiemVuChuyen,
  Prisma,
  TrangThaiBaoTri,
  TrangThaiChiTietDatVe,
  TrangThaiChuyenXe,
  TrangThaiDatVe,
  TrangThaiHoanTien,
  TrangThaiKhaiThac,
  TrangThaiNhanSu,
  TrangThaiThanhToan,
  TrangThaiVeXe,
  TrangThaiXe,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../config/db';
import { RabbitMqService } from '../../config/rabbitmq';
import { getVietnamDateString, normalizeVietnamDateTime, parseDateOnlyUtc } from '../../lib/datetime';
import { AuditService } from '../rbac/audit.service';
import { RoutesService } from '../routes/routes.service';
import {
  AssignCrewDto,
  CancelTripDto,
  CreateRecurringScheduleDto,
  CreateScheduleDto,
  SwapVehicleDto,
  UpdateDisruptionDto,
  UpdateScheduleStatusDto,
} from './schedules.dto';

const ALLOWED_STATUS_TRANSITIONS: Record<TrangThaiChuyenXe, TrangThaiChuyenXe[]> = {
  [TrangThaiChuyenXe.NHAP]: [TrangThaiChuyenXe.MO_BAN, TrangThaiChuyenXe.DA_HUY],
  [TrangThaiChuyenXe.MO_BAN]: [TrangThaiChuyenXe.SAN_SANG, TrangThaiChuyenXe.DA_HUY],
  [TrangThaiChuyenXe.SAN_SANG]: [TrangThaiChuyenXe.DANG_CHAY, TrangThaiChuyenXe.DA_HUY],
  [TrangThaiChuyenXe.DANG_CHAY]: [TrangThaiChuyenXe.HOAN_THANH],
  [TrangThaiChuyenXe.HOAN_THANH]: [],
  [TrangThaiChuyenXe.DA_HUY]: [],
};

@Injectable()
export class SchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly routesService: RoutesService,
    private readonly audit: AuditService,
    private readonly rabbitMq: RabbitMqService,
  ) {}

  private isLicenseValidForVehicle(hang: HangBangLai | null, loaiXe: LoaiXe): boolean {
    if (!hang) return false;
    if (loaiXe === LoaiXe.GHE_NGOI_29 || loaiXe === LoaiXe.LIMOUSINE_29) {
      return hang === HangBangLai.D || hang === HangBangLai.E;
    }
    return hang === HangBangLai.E;
  }

  private async getMinRestHours(tx: Prisma.TransactionClient | PrismaService = this.prisma): Promise<number> {
    const policy = await tx.chinhSachHeThong.findFirst({
      where: { loaiChinhSach: LoaiChinhSach.NGHI_TAI_XE, trangThai: 'HIEU_LUC' },
      orderBy: { hieuLucTu: 'desc' },
    });
    const cfg = policy?.cauHinhJson as { minRestHours?: number } | undefined;
    return cfg?.minRestHours ?? 4;
  }

  private async assertVehicleAvailable(
    tx: Prisma.TransactionClient | PrismaService,
    maXe: string,
    start: Date,
    end: Date,
    excludeMaChuyen?: string,
  ) {
    const xe = await tx.xe.findUnique({ where: { maXe } });
    if (!xe) throw new NotFoundException('Không tìm thấy phương tiện');
    if (xe.trangThai !== TrangThaiXe.SAN_SANG || xe.trangThaiBaoTri !== TrangThaiBaoTri.BINH_THUONG) {
      throw new ConflictException({
        code: 'VEHICLE_NOT_READY',
        message: 'Phương tiện không ở trạng thái sẵn sàng hoặc đang bảo trì',
      });
    }
    const tripDay = parseDateOnlyUtc(getVietnamDateString(start));
    if (xe.hanDangKiem < tripDay) {
      throw new ConflictException({
        code: 'VEHICLE_INSPECTION_EXPIRED',
        message: 'Phương tiện đã hết hạn đăng kiểm tại ngày khởi hành',
      });
    }

    const overlap = await tx.chuyenXe.findFirst({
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
    if (route.trangThai !== TrangThaiKhaiThac.HOAT_DONG) {
      throw new ConflictException({ code: 'ROUTE_INACTIVE', message: 'Tuyến đường đã ngừng khai thác' });
    }
    if (dto.giaVeCoBan < Number(route.giaToiThieu) || dto.giaVeCoBan > Number(route.giaToiDa)) {
      throw new BadRequestException('Giá vé cơ bản phải nằm trong khung giá [giaToiThieu, giaToiDa] của tuyến');
    }

    const start = normalizeVietnamDateTime(dto.gioKhoiHanh);
    const totalMinutes = stops[stops.length - 1].thoiGianDuKienPhut;
    const end = dto.gioDenDuKien
      ? normalizeVietnamDateTime(dto.gioDenDuKien)
      : new Date(start.getTime() + totalMinutes * 60000);
    if (end <= start) {
      throw new BadRequestException('gioDenDuKien phải lớn hơn gioKhoiHanh');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${dto.maXe}))`;
      await this.assertVehicleAvailable(tx, dto.maXe, start, end);
      const trip = await tx.chuyenXe.create({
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
      await tx.nhatKyKiemToan.create({
        data: {
          maNguoiDung: actorId,
          hanhDong: 'CREATE_SCHEDULE',
          doiTuong: 'ChuyenXe',
          maDoiTuong: trip.maChuyen,
          duLieuMoi: trip as unknown as Prisma.InputJsonValue,
        },
      });
      return trip;
    });

    return created;
  }

  async createRecurring(dto: CreateRecurringScheduleDto, actorId: string) {
    const created = [];
    const base = normalizeVietnamDateTime(dto.startDate);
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

  async assertCrewEligible(
    maChuyen: string,
    maNhanVien: string,
    nhiemVu: NhiemVuChuyen,
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<void> {
    const chuyen = await tx.chuyenXe.findUnique({
      where: { maChuyen },
      include: { xe: true },
    });
    if (!chuyen) throw new NotFoundException('Không tìm thấy chuyến xe');

    const nv = await tx.nhanVien.findUnique({ where: { maNhanVien } });
    if (!nv || nv.trangThaiNhanSu !== TrangThaiNhanSu.DANG_LAM_VIEC) {
      throw new ConflictException({
        code: 'CREW_UNAVAILABLE',
        message: 'Nhân viên không ở trạng thái đang làm việc',
      });
    }

    const isDriverTask = nhiemVu === NhiemVuChuyen.TAI_XE_CHINH || nhiemVu === NhiemVuChuyen.TAI_XE_PHU;
    if (isDriverTask) {
      if (nv.chucVu !== ChucVu.TAI_XE) {
        throw new ConflictException({
          code: 'INVALID_CREW_POSITION',
          message: 'Chỉ nhân viên có chức vụ TAI_XE mới được phân công lái xe',
        });
      }
      if (!this.isLicenseValidForVehicle(nv.hangBangLai, chuyen.xe.loaiXe)) {
        throw new ConflictException({
          code: 'DRIVER_LICENSE_INCOMPATIBLE',
          message: `Hạng bằng lái (${nv.hangBangLai ?? 'chưa có'}) không phù hợp loại xe ${chuyen.xe.loaiXe}`,
        });
      }
      const tripDay = parseDateOnlyUtc(getVietnamDateString(chuyen.gioKhoiHanh));
      if (!nv.ngayHetHanBang || nv.ngayHetHanBang < tripDay) {
        throw new ConflictException({
          code: 'DRIVER_LICENSE_EXPIRED',
          message: 'Giấy phép lái xe đã hết hạn tại ngày khởi hành',
        });
      }
    } else if (nv.chucVu !== ChucVu.PHU_XE && nv.chucVu !== ChucVu.TAI_XE) {
      throw new ConflictException({
        code: 'INVALID_CREW_POSITION',
        message: 'Chỉ nhân viên có chức vụ PHU_XE hoặc TAI_XE mới được phân công phụ xe',
      });
    }

    const minRestHours = await this.getMinRestHours(tx);
    const restMs = minRestHours * 3600 * 1000;
    const windowStart = new Date(chuyen.gioKhoiHanh.getTime() - restMs);
    const windowEnd = new Date(chuyen.gioDenDuKien.getTime() + restMs);

    const conflictingAssignment = await tx.phanCongChuyenXe.findFirst({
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

  async getEligibleCrew(maChuyen: string) {
    const chuyen = await this.prisma.chuyenXe.findUnique({
      where: { maChuyen },
      include: { xe: true },
    });
    if (!chuyen) throw new NotFoundException('Không tìm thấy chuyến xe');

    const minRestHours = await this.getMinRestHours(this.prisma);
    const restMs = minRestHours * 3600 * 1000;
    const windowStart = new Date(chuyen.gioKhoiHanh.getTime() - restMs);
    const windowEnd = new Date(chuyen.gioDenDuKien.getTime() + restMs);
    const tripDay = parseDateOnlyUtc(getVietnamDateString(chuyen.gioKhoiHanh));

    const [staff, conflicting] = await Promise.all([
      this.prisma.nhanVien.findMany({
        where: {
          trangThaiNhanSu: TrangThaiNhanSu.DANG_LAM_VIEC,
          chucVu: { in: [ChucVu.TAI_XE, ChucVu.PHU_XE] },
        },
        include: {
          nguoiDung: { select: { tenDangNhap: true } },
        },
        orderBy: [{ chucVu: 'asc' }, { hoTen: 'asc' }],
      }),
      this.prisma.phanCongChuyenXe.findMany({
        where: {
          maChuyen: { not: maChuyen },
          chuyen: {
            trangThai: { not: TrangThaiChuyenXe.DA_HUY },
            gioKhoiHanh: { lt: windowEnd },
            gioDenDuKien: { gt: windowStart },
          },
        },
        select: { maNhanVien: true },
      }),
    ]);

    const busyIds = new Set(conflicting.map((c) => c.maNhanVien));

    return staff.filter((nv) => {
      if (busyIds.has(nv.maNhanVien)) {
        return false;
      }
      if (nv.chucVu === ChucVu.TAI_XE) {
        if (!this.isLicenseValidForVehicle(nv.hangBangLai, chuyen.xe.loaiXe)) {
          return false;
        }
        if (!nv.ngayHetHanBang || nv.ngayHetHanBang < tripDay) {
          return false;
        }
      }
      return true;
    });
  }

  async assignCrew(maChuyen: string, dto: AssignCrewDto, actorId: string) {
    if (
      dto.expectedVersion !== undefined &&
      (typeof dto.expectedVersion !== 'number' ||
        !Number.isInteger(dto.expectedVersion) ||
        dto.expectedVersion < 0 ||
        dto.expectedVersion > 2147483647)
    ) {
      throw new BadRequestException({
        code: 'INVALID_CREW_VERSION',
        message: 'Phiên bản kíp lái (expectedVersion) không hợp lệ',
      });
    }

    const seenIds = new Set<string>();
    for (const item of dto.assignments) {
      if (seenIds.has(item.maNhanVien)) {
        throw new BadRequestException({
          code: 'DUPLICATE_CREW_MEMBER',
          message: 'Không được phân công trùng lặp cùng một nhân viên trên một chuyến',
        });
      }
      seenIds.add(item.maNhanVien);
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT ma_chuyen FROM chuyen_xe WHERE ma_chuyen = ${maChuyen}::uuid FOR UPDATE`;
      const trip = await tx.chuyenXe.findUnique({
        where: { maChuyen },
        include: { phanCongs: true },
      });
      if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe');
      if (trip.trangThai === TrangThaiChuyenXe.HOAN_THANH || trip.trangThai === TrangThaiChuyenXe.DA_HUY) {
        throw new ConflictException({ code: 'TRIP_CLOSED', message: 'Không thể phân công kíp lái cho chuyến đã hoàn thành hoặc đã hủy' });
      }

      if (dto.expectedVersion !== undefined && trip.crewVersion !== dto.expectedVersion) {
        throw new ConflictException({
          code: 'CREW_VERSION_CONFLICT',
          message: 'Danh sách kíp lái đã được cập nhật bởi người khác. Vui lòng tải lại.',
        });
      }

      // When expectedVersion is provided, perform exact versioned replacement (allowing explicit deletions & role changes).
      // When omitted by legacy versionless callers, only allow safe append of new members and reject conflicting duties.
      const finalAssignments =
        dto.expectedVersion !== undefined
          ? dto.assignments
          : (() => {
              const merged = new Map(trip.phanCongs.map((p) => [p.maNhanVien, p.nhiemVu]));
              for (const item of dto.assignments) {
                if (merged.has(item.maNhanVien)) {
                  if (merged.get(item.maNhanVien) !== item.nhiemVu) {
                    throw new ConflictException({
                      code: 'CREW_VERSION_CONFLICT',
                      message: 'Danh sách kíp lái đã được cập nhật bởi người khác. Vui lòng tải lại.',
                    });
                  }
                  continue;
                }
                merged.set(item.maNhanVien, item.nhiemVu);
              }
              return Array.from(merged.entries()).map(([maNhanVien, nhiemVu]) => ({ maNhanVien, nhiemVu }));
            })();

      if (
        (trip.trangThai === TrangThaiChuyenXe.SAN_SANG || trip.trangThai === TrangThaiChuyenXe.DANG_CHAY) &&
        !finalAssignments.some((a) => a.nhiemVu === NhiemVuChuyen.TAI_XE_CHINH)
      ) {
        throw new ConflictException({
          code: 'MISSING_MAIN_DRIVER',
          message: 'Chuyến đã SAN_SANG hoặc DANG_CHAY phải luôn có ít nhất 1 TAI_XE_CHINH',
        });
      }

      const sortedStaffIds = [...new Set(finalAssignments.map((a) => a.maNhanVien))].sort();
      for (const staffId of sortedStaffIds) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${staffId}))`;
      }
      for (const item of finalAssignments) {
        await this.assertCrewEligible(maChuyen, item.maNhanVien, item.nhiemVu, tx);
      }

      await tx.phanCongChuyenXe.deleteMany({ where: { maChuyen } });
      await tx.phanCongChuyenXe.createMany({
        data: finalAssignments.map((a) => ({
          maChuyen,
          maNhanVien: a.maNhanVien,
          nhiemVu: a.nhiemVu,
        })),
      });
      await tx.chuyenXe.update({
        where: { maChuyen },
        data: { crewVersion: { increment: 1 } },
      });
      await tx.nhatKyKiemToan.create({
        data: {
          maNguoiDung: actorId,
          hanhDong: 'ASSIGN_CREW',
          doiTuong: 'ChuyenXe',
          maDoiTuong: maChuyen,
          duLieuMoi: finalAssignments as unknown as Prisma.InputJsonValue,
        },
      });
      return tx.phanCongChuyenXe.findMany({
        where: { maChuyen },
        include: { nhanVien: true },
      });
    });
  }

  async updateStatus(maChuyen: string, dto: UpdateScheduleStatusDto, actorId: string) {
    const existing = await this.prisma.chuyenXe.findUnique({
      where: { maChuyen },
      include: { phanCongs: true },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy chuyến xe');

    const allowed = ALLOWED_STATUS_TRANSITIONS[existing.trangThai] ?? [];
    if (!allowed.includes(dto.trangThai)) {
      throw new ConflictException({
        code: 'INVALID_STATUS_TRANSITION',
        message: `Không thể chuyển trạng thái chuyến từ ${existing.trangThai} sang ${dto.trangThai}`,
      });
    }

    if (dto.trangThai === TrangThaiChuyenXe.MO_BAN) {
      await this.assertVehicleAvailable(this.prisma, existing.maXe, existing.gioKhoiHanh, existing.gioDenDuKien, maChuyen);
    }

    if (dto.trangThai === TrangThaiChuyenXe.SAN_SANG) {
      const hasMainDriver = existing.phanCongs.some((p) => p.nhiemVu === NhiemVuChuyen.TAI_XE_CHINH);
      if (!hasMainDriver) {
        throw new ConflictException({
          code: 'MISSING_MAIN_DRIVER',
          message: 'Chuyến xe phải có ít nhất 1 TAI_XE_CHINH trước khi chuyển sang SAN_SANG',
        });
      }
    }

    if (dto.trangThai === TrangThaiChuyenXe.DA_HUY) {
      const activeBookings = await this.prisma.chiTietDatVe.count({
        where: { maChuyen, trangThai: { in: ['CHO_THANH_TOAN', 'DA_THANH_TOAN', 'DA_LEN_XE'] } },
      });
      if (activeBookings > 0) {
        throw new ConflictException({
          code: 'TRIP_HAS_ACTIVE_BOOKINGS',
          message: 'Chuyến xe đang có vé hiệu lực; cần sử dụng quy trình hủy chuyến kèm hoàn tiền',
        });
      }
    }

    const updated = await this.prisma.chuyenXe.update({
      where: { maChuyen },
      data: {
        trangThai: dto.trangThai,
        gioDiThucTe: dto.trangThai === TrangThaiChuyenXe.DANG_CHAY ? new Date() : undefined,
        gioDenThucTe: dto.trangThai === TrangThaiChuyenXe.HOAN_THANH ? new Date() : undefined,
      },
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
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT ma_chuyen FROM chuyen_xe WHERE ma_chuyen = ${maChuyen}::uuid FOR UPDATE`;

      const chuyen = await tx.chuyenXe.findUnique({
        where: { maChuyen },
        include: { xe: true, phanCongs: { include: { nhanVien: true } } },
      });
      if (!chuyen) throw new NotFoundException('Không tìm thấy chuyến xe');
      if (
        chuyen.trangThai === TrangThaiChuyenXe.DANG_CHAY ||
        chuyen.trangThai === TrangThaiChuyenXe.HOAN_THANH ||
        chuyen.trangThai === TrangThaiChuyenXe.DA_HUY
      ) {
        throw new ConflictException({
          code: 'TRIP_NOT_SWAPPABLE',
          message: `Không thể đổi xe khi chuyến đang ở trạng thái ${chuyen.trangThai}`,
        });
      }
      if (chuyen.maXe === dto.maXeMoi) {
        throw new BadRequestException('Xe mới phải khác xe hiện tại');
      }

      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${dto.maXeMoi}))`;
      const newXe = await this.assertVehicleAvailable(tx, dto.maXeMoi, chuyen.gioKhoiHanh, chuyen.gioDenDuKien, maChuyen);

      // Re-validate assigned drivers' licenses against the replacement vehicle type
      for (const assignment of chuyen.phanCongs) {
        if (
          assignment.nhiemVu === NhiemVuChuyen.TAI_XE_CHINH ||
          assignment.nhiemVu === NhiemVuChuyen.TAI_XE_PHU
        ) {
          if (!this.isLicenseValidForVehicle(assignment.nhanVien.hangBangLai, newXe.loaiXe)) {
            throw new ConflictException({
              code: 'ASSIGNED_DRIVER_LICENSE_INCOMPATIBLE',
              message: `Tài xế ${assignment.nhanVien.hoTen} (${assignment.nhanVien.hangBangLai ?? 'chưa có'}) không đủ hạng bằng lái cho xe thay thế ${newXe.loaiXe}`,
            });
          }
        }
      }

      const activeDetails = await tx.chiTietDatVe.findMany({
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

      const newSeats = await tx.ghe.findMany({ where: { maXe: dto.maXeMoi } });
      const newSeatByCode = new Map(newSeats.map((s) => [s.soGhe, s.maGhe]));

      let remappedSeats = 0;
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
        remappedSeats++;
      }

      await tx.chuyenXe.update({
        where: { maChuyen },
        data: { maXe: dto.maXeMoi },
      });

      await tx.nhatKyKiemToan.create({
        data: {
          maNguoiDung: actorId,
          hanhDong: 'SWAP_VEHICLE',
          doiTuong: 'ChuyenXe',
          maDoiTuong: maChuyen,
          duLieuCu: { maXe: chuyen.maXe },
          duLieuMoi: { maXe: dto.maXeMoi, lyDo: dto.lyDo, remappedSeats },
        },
      });

      return { maChuyen, maXeCu: chuyen.maXe, maXeMoi: dto.maXeMoi, remappedSeats };
    });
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

  async updateScheduleDisruption(maChuyen: string, dto: UpdateDisruptionDto, actorId: string) {
    const trip = await this.prisma.chuyenXe.findUnique({
      where: { maChuyen },
      include: {
        datVes: {
          where: { trangThai: { in: [TrangThaiDatVe.DA_THANH_TOAN, TrangThaiDatVe.CHO_THANH_TOAN] } },
          include: { khachHang: true },
        },
      },
    });
    if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe');

    const updateData: Prisma.ChuyenXeUpdateInput = {};
    if (dto.congDon !== undefined) updateData.congDon = dto.congDon;
    if (dto.gioKhoiHanh !== undefined) {
      const nextDep = normalizeVietnamDateTime(dto.gioKhoiHanh);
      const durationMs = trip.gioDenDuKien.getTime() - trip.gioKhoiHanh.getTime();
      updateData.gioKhoiHanh = nextDep;
      updateData.gioDenDuKien = new Date(nextDep.getTime() + Math.max(0, durationMs));
    }

    const updated = await this.prisma.chuyenXe.update({
      where: { maChuyen },
      data: updateData,
    });

    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'SCHEDULE_DISRUPTION',
      doiTuong: 'ChuyenXe',
      maDoiTuong: maChuyen,
      duLieuCu: { gioKhoiHanh: trip.gioKhoiHanh, congDon: trip.congDon },
      duLieuMoi: { gioKhoiHanh: updated.gioKhoiHanh, congDon: updated.congDon, lyDo: dto.lyDo },
    });

    const batchId = randomUUID().slice(0, 8);
    for (const dv of trip.datVes) {
      await this.rabbitMq
        .publish('trip.schedule_changed', {
          eventId: `${maChuyen}:${dv.maDatVe}:${batchId}`,
          maChuyen,
          maDatVe: dv.maDatVe,
          maNguoiDung: dv.khachHang.maNguoiDung,
          lienHe: dv.khachHang.soDienThoai,
          tieuDe: 'Thông báo điều chỉnh lịch chạy BusFlow',
          noiDung: `Chuyến xe đã điều chỉnh (${dto.lyDo}). Cổng đón: ${updated.congDon ?? 'Đang cập nhật'}.`,
        })
        .catch(() => undefined);
    }

    return { chuyen: updated, notifiedBookings: trip.datVes.length };
  }

  async cancelTrip(maChuyen: string, dto: CancelTripDto, actorId: string) {
    const trip = await this.prisma.chuyenXe.findUnique({
      where: { maChuyen },
      include: {
        datVes: {
          where: { trangThai: { in: [TrangThaiDatVe.DA_THANH_TOAN, TrangThaiDatVe.CHO_THANH_TOAN] } },
          include: {
            khachHang: true,
            thanhToans: {
              where: { trangThai: TrangThaiThanhToan.THANH_CONG },
              orderBy: { thoiGianThanhToan: 'desc' },
            },
          },
        },
      },
    });
    if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe');
    if (trip.trangThai === TrangThaiChuyenXe.HOAN_THANH || trip.trangThai === TrangThaiChuyenXe.DA_HUY) {
      throw new ConflictException('Chuyến xe đã hoàn thành hoặc đã hủy');
    }

    const refundsCreated = await this.prisma.$transaction(async (tx) => {
      await tx.chuyenXe.update({
        where: { maChuyen },
        data: { trangThai: TrangThaiChuyenXe.DA_HUY },
      });

      const bookingIds = trip.datVes.map((d) => d.maDatVe);
      if (bookingIds.length > 0) {
        await tx.datVe.updateMany({
          where: { maDatVe: { in: bookingIds } },
          data: { trangThai: TrangThaiDatVe.DA_HUY },
        });
        await tx.chiTietDatVe.updateMany({
          where: { maDatVe: { in: bookingIds } },
          data: { trangThai: TrangThaiChiTietDatVe.DA_HUY },
        });
        await tx.veXe.updateMany({
          where: { chiTiet: { maDatVe: { in: bookingIds } } },
          data: { trangThai: TrangThaiVeXe.DA_HUY },
        });
      }

      const refunds = [];
      for (const dv of trip.datVes) {
        const paid = dv.thanhToans[0];
        if (dv.trangThai === TrangThaiDatVe.DA_THANH_TOAN && paid && Number(dv.tongTien) > 0) {
          const ht = await tx.hoanTien.create({
            data: {
              maDatVe: dv.maDatVe,
              maThanhToan: paid.maThanhToan,
              loaiHoan: LoaiHoanTien.HUY_CHUYEN_NHA_XE,
              soTien: dv.tongTien,
              trangThai: TrangThaiHoanTien.CHO_HOAN,
            },
          });
          refunds.push(ht);
        }
      }

      await tx.nhatKyKiemToan.create({
        data: {
          maNguoiDung: actorId,
          hanhDong: 'CANCEL_TRIP_BULK_REFUND',
          doiTuong: 'ChuyenXe',
          maDoiTuong: maChuyen,
          duLieuMoi: { lyDo: dto.lyDo, refundCount: refunds.length },
        },
      });

      return refunds;
    });

    const batchId = randomUUID().slice(0, 8);
    for (const dv of trip.datVes) {
      await this.rabbitMq
        .publish('trip.schedule_changed', {
          eventId: `cancel:${maChuyen}:${dv.maDatVe}:${batchId}`,
          maChuyen,
          maDatVe: dv.maDatVe,
          maNguoiDung: dv.khachHang.maNguoiDung,
          lienHe: dv.khachHang.soDienThoai,
          tieuDe: 'Thông báo hủy chuyến & hoàn tiền 100%',
          noiDung: `Chuyến xe đã bị hủy do: ${dto.lyDo}. Nhà xe sẽ hoàn lại 100% giá vé cho quý khách.`,
        })
        .catch(() => undefined);
    }

    return { maChuyen, trangThai: TrangThaiChuyenXe.DA_HUY, refundsCreated: refundsCreated.length };
  }
}
