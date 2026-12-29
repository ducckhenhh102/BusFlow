import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  KenhBan,
  LoaiBienDongDiem,
  Prisma,
  TrangThaiChiTietDatVe,
  TrangThaiChuyenXe,
  TrangThaiDatVe,
  TrangThaiHoaDon,
  TrangThaiThanhToan,
  TrangThaiVeXe,
  TrangThaiYeuCauDoiHuy,
} from '@prisma/client';
import { randomBytes, randomUUID } from 'crypto';
import { PrismaReadService, PrismaService } from '../../config/db';
import { calculateSeatFare } from '../../lib/pricing';
import { signTicketQr } from '../../lib/qr';
import { expireStaleHoldsInTx } from '../../queues/hold-expiry.cron';
import { SeatEventsGateway } from '../../realtime/seat-events.gateway';
import { CounterBookingDto, CreateHoldDto, SearchTripsQueryDto, WalkInCustomerDto } from './booking.dto';
import { SeatLockService } from './seat-lock.service';

function normalizePhone(raw: string): string {
  const compact = raw.trim().replace(/[\s-]+/g, '');
  if (compact.startsWith('+84')) {
    return `0${compact.slice(3)}`;
  }
  return compact;
}

function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function activeSeatDetailWhere(now: Date): Prisma.ChiTietDatVeWhereInput {
  return {
    OR: [
      { trangThai: { in: [TrangThaiChiTietDatVe.DA_THANH_TOAN, TrangThaiChiTietDatVe.DA_LEN_XE] } },
      {
        trangThai: TrangThaiChiTietDatVe.CHO_THANH_TOAN,
        datVe: {
          trangThai: TrangThaiDatVe.CHO_THANH_TOAN,
          thoiHanThanhToan: { gte: now },
        },
      },
    ],
  };
}

@Injectable()
export class BookingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly prismaRead: PrismaReadService,
    private readonly seatLock: SeatLockService,
    private readonly seatEvents: SeatEventsGateway,
  ) {}

  private hasHopOverlap(lockedHops: Set<number> | undefined, thuTuLen: number, thuTuXuong: number): boolean {
    if (!lockedHops || lockedHops.size === 0) return false;
    for (let hop = thuTuLen; hop < thuTuXuong; hop++) {
      if (lockedHops.has(hop)) return true;
    }
    return false;
  }

  private async releaseLocksBestEffort(
    maChuyen: string,
    maGheList: string[],
    thuTuLen: number,
    thuTuXuong: number,
    token: string,
  ) {
    for (const maGhe of maGheList) {
      await this.seatLock.release({ maChuyen, maGhe, thuTuLen, thuTuXuong, token }).catch(() => undefined);
    }
  }

  async searchTrips(query: SearchTripsQueryDto) {
    const dayStart = new Date(`${query.date}T00:00:00+07:00`);
    const dayEnd = new Date(`${query.date}T23:59:59.999+07:00`);
    if (Number.isNaN(dayStart.getTime())) {
      throw new BadRequestException('Ngày khởi hành không hợp lệ (YYYY-MM-DD)');
    }

    const now = new Date();
    const trips = await this.prismaRead.chuyenXe.findMany({
      where: {
        trangThai: TrangThaiChuyenXe.MO_BAN,
        gioKhoiHanh: { gte: dayStart, lte: dayEnd },
        ...(query.loaiXe ? { xe: { loaiXe: query.loaiXe as any } } : {}),
        tuyen: {
          tuyenTrams: {
            some: { maTram: query.fromStopId },
          },
        },
      },
      include: {
        tuyen: {
          include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' }, include: { tram: true } } },
        },
        xe: { include: { ghes: true } },
        chiTietDatVes: {
          where: activeSeatDetailWhere(now),
        },
      },
      orderBy: { gioKhoiHanh: 'asc' },
    });

    const nowMs = Date.now();
    const matched = trips
      .map((trip) => {
        const fromStop = trip.tuyen.tuyenTrams.find((s) => s.maTram === query.fromStopId);
        const toStop = trip.tuyen.tuyenTrams.find((s) => s.maTram === query.toStopId);
        if (!fromStop || !toStop || fromStop.thuTuDung >= toStop.thuTuDung) return null;

        const stops = trip.tuyen.tuyenTrams.map((s) => ({
          thuTuDung: s.thuTuDung,
          giaTichLuyTuDau: Number(s.giaTichLuyTuDau),
        }));
        const baseSegmentPrice = calculateSeatFare(
          Number(trip.giaVeCoBan),
          stops,
          fromStop.thuTuDung,
          toStop.thuTuDung,
          trip.xe.ghes[0]?.loaiGhe ?? 'THUONG',
        );

        if (query.minPrice !== undefined && baseSegmentPrice < query.minPrice) return null;
        if (query.maxPrice !== undefined && baseSegmentPrice > query.maxPrice) return null;

        const occupiedSeats = new Set(
          trip.chiTietDatVes
            .filter((ct) => ct.thuTuLen < toStop.thuTuDung && ct.thuTuXuong > fromStop.thuTuDung)
            .map((ct) => ct.maGhe),
        );
        const totalSeats = trip.xe.ghes.length;
        const availableSeats = Math.max(0, totalSeats - occupiedSeats.size);

        const availRatio = totalSeats > 0 ? availableSeats / totalSeats : 0;
        const priceScore = 1 / Math.max(1, baseSegmentPrice / 100000);
        const hoursAway = Math.max(1, Math.abs(trip.gioKhoiHanh.getTime() - nowMs) / 3600000);
        const timeScore = 1 / hoursAway;
        const score = availRatio * 0.5 + priceScore * 0.3 + timeScore * 0.2;

        return {
          maChuyen: trip.maChuyen,
          gioKhoiHanh: trip.gioKhoiHanh,
          gioDenDuKien: trip.gioDenDuKien,
          trangThai: trip.trangThai,
          giaVeTu: baseSegmentPrice,
          availableSeats,
          totalSeats,
          score,
          tuyen: {
            maTuyen: trip.tuyen.maTuyen,
            maTuyenCode: trip.tuyen.maTuyenCode,
            benDi: fromStop.tram.tenTram,
            benDen: toStop.tram.tenTram,
          },
          xe: {
            maXe: trip.xe.maXe,
            bienSo: trip.xe.bienSo,
            loaiXe: trip.xe.loaiXe,
          },
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (query.sort === 'price') {
      matched.sort((a, b) => a.giaVeTu - b.giaVeTu);
    } else if (query.sort === 'time') {
      matched.sort((a, b) => a.gioKhoiHanh.getTime() - b.gioKhoiHanh.getTime());
    } else {
      matched.sort((a, b) => b.score - a.score);
    }

    return matched;
  }

  async getSeatMap(maChuyen: string, fromStopId: string, toStopId: string) {
    const trip = await this.prisma.chuyenXe.findUnique({
      where: { maChuyen },
      include: {
        tuyen: { include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } } },
        xe: { include: { ghes: { orderBy: { soGhe: 'asc' } } } },
      },
    });
    if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe');

    const fromStop = trip.tuyen.tuyenTrams.find((s) => s.maTram === fromStopId);
    const toStop = trip.tuyen.tuyenTrams.find((s) => s.maTram === toStopId);
    if (!fromStop || !toStop || fromStop.thuTuDung >= toStop.thuTuDung) {
      throw new BadRequestException('Điểm đón và điểm trả không hợp lệ trên tuyến');
    }

    const now = new Date();
    const dbOccupied = await this.prisma.chiTietDatVe.findMany({
      where: {
        maChuyen,
        thuTuLen: { lt: toStop.thuTuDung },
        thuTuXuong: { gt: fromStop.thuTuDung },
        ...activeSeatDetailWhere(now),
      },
      select: { maGhe: true, trangThai: true },
    });

    const soldSet = new Set<string>();
    const dbHeldSet = new Set<string>();
    for (const ct of dbOccupied) {
      if (ct.trangThai === TrangThaiChiTietDatVe.DA_THANH_TOAN || ct.trangThai === TrangThaiChiTietDatVe.DA_LEN_XE) {
        soldSet.add(ct.maGhe);
      } else {
        dbHeldSet.add(ct.maGhe);
      }
    }

    const redisLocked = await this.seatLock.getLockedHops(maChuyen);
    const stops = trip.tuyen.tuyenTrams.map((s) => ({
      thuTuDung: s.thuTuDung,
      giaTichLuyTuDau: Number(s.giaTichLuyTuDau),
    }));

    return {
      maChuyen,
      thuTuLen: fromStop.thuTuDung,
      thuTuXuong: toStop.thuTuDung,
      seats: trip.xe.ghes.map((g) => {
        let trangThai: 'TRONG' | 'DANG_GIU' | 'DA_BAN' = 'TRONG';
        if (soldSet.has(g.maGhe)) {
          trangThai = 'DA_BAN';
        } else if (
          dbHeldSet.has(g.maGhe) ||
          this.hasHopOverlap(redisLocked.get(g.maGhe), fromStop.thuTuDung, toStop.thuTuDung)
        ) {
          trangThai = 'DANG_GIU';
        }
        return {
          maGhe: g.maGhe,
          soGhe: g.soGhe,
          loaiGhe: g.loaiGhe,
          tang: g.tang,
          trangThai,
          giaVe: calculateSeatFare(
            Number(trip.giaVeCoBan),
            stops,
            fromStop.thuTuDung,
            toStop.thuTuDung,
            g.loaiGhe,
          ),
        };
      }),
    };
  }

  async createHold(dto: CreateHoldDto, userId: string) {
    const uniqueSeats = [...new Set(dto.maGheList)];
    if (uniqueSeats.length !== dto.maGheList.length) {
      throw new BadRequestException('Danh sách ghế không được trùng lặp');
    }

    const trip = await this.prisma.chuyenXe.findUnique({
      where: { maChuyen: dto.maChuyen },
      include: {
        tuyen: { include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } } },
        xe: { include: { ghes: true } },
      },
    });
    if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe');
    if (trip.trangThai !== TrangThaiChuyenXe.MO_BAN) {
      throw new ConflictException({ code: 'TRIP_NOT_OPEN', message: 'Chuyến xe không ở trạng thái mở bán' });
    }

    const fromStop = trip.tuyen.tuyenTrams.find((s) => s.maTram === dto.maTramLen);
    const toStop = trip.tuyen.tuyenTrams.find((s) => s.maTram === dto.maTramXuong);
    if (!fromStop || !toStop || fromStop.thuTuDung >= toStop.thuTuDung) {
      throw new BadRequestException('Điểm đón/trả không hợp lệ');
    }

    const seatMap = new Map(trip.xe.ghes.map((g) => [g.maGhe, g]));
    for (const maGhe of uniqueSeats) {
      if (!seatMap.has(maGhe)) {
        throw new BadRequestException(`Ghế ${maGhe} không thuộc xe của chuyến này`);
      }
    }

    const token = randomUUID();
    const acquired: string[] = [];
    try {
      for (const maGhe of uniqueSeats) {
        const ok = await this.seatLock.acquire({
          maChuyen: dto.maChuyen,
          maGhe,
          thuTuLen: fromStop.thuTuDung,
          thuTuXuong: toStop.thuTuDung,
          token,
          ttlSeconds: 600,
        });
        if (!ok) {
          throw new ConflictException({ code: 'SEAT_LOCKED', message: 'Ghế đang được giữ bởi hành khách khác' });
        }
        acquired.push(maGhe);
      }

      const stops = trip.tuyen.tuyenTrams.map((s) => ({
        thuTuDung: s.thuTuDung,
        giaTichLuyTuDau: Number(s.giaTichLuyTuDau),
      }));

      const booking = await this.prisma.$transaction(async (tx) => {
        const now = new Date();
        // QA-022: Atomically expire stale holds using FOR UPDATE SKIP LOCKED
        await expireStaleHoldsInTx(tx, now, dto.maChuyen);

        // QA-021: Lock customer row before checking/reserving loyalty points
        await tx.$executeRaw`SELECT ma_khach_hang FROM khach_hang WHERE ma_nguoi_dung = ${userId}::uuid FOR UPDATE`;
        const khachHang = await tx.khachHang.findUnique({ where: { maNguoiDung: userId } });
        if (!khachHang) throw new NotFoundException('Không tìm thấy hồ sơ hành khách');

        const seatDetails = uniqueSeats.map((maGhe) => {
          const ghe = seatMap.get(maGhe)!;
          return {
            maGhe,
            giaVe: calculateSeatFare(
              Number(trip.giaVeCoBan),
              stops,
              fromStop.thuTuDung,
              toStop.thuTuDung,
              ghe.loaiGhe,
            ),
          };
        });

        const grossTotal = seatDetails.reduce((sum, s) => sum + s.giaVe, 0);
        const diemSuDung = dto.diemSuDung ?? 0;
        let soTienGiamDiem = 0;
        if (diemSuDung > 0) {
          if (diemSuDung > khachHang.tongDiem) {
            throw new BadRequestException('Số điểm sử dụng vượt quá điểm tích lũy hiện có');
          }
          soTienGiamDiem = diemSuDung * 1000;
          if (soTienGiamDiem > Math.floor(grossTotal * 0.5)) {
            throw new BadRequestException('Điểm thưởng chỉ được giảm tối đa 50% tổng giá trị đơn');
          }
        }

        const tongTien = Math.max(0, grossTotal - soTienGiamDiem);
        const thoiHanThanhToan = new Date(now.getTime() + 600 * 1000);

        const datVe = await tx.datVe.create({
          data: {
            maKhachHang: khachHang.maKhachHang,
            maChuyen: dto.maChuyen,
            kenhBan: KenhBan.TRUC_TUYEN,
            tongTien,
            diemSuDung,
            soTienGiamDiem,
            trangThai: TrangThaiDatVe.CHO_THANH_TOAN,
            maTokenGiuCho: token,
            thoiHanThanhToan,
          },
        });

        // QA-021: Reserve loyalty points immediately inside the locked hold transaction
        if (diemSuDung > 0) {
          await tx.khachHang.update({
            where: { maKhachHang: khachHang.maKhachHang },
            data: { tongDiem: { decrement: diemSuDung } },
          });
          await tx.lichSuDiemThuong.create({
            data: {
              maKhachHang: khachHang.maKhachHang,
              maDatVe: datVe.maDatVe,
              loaiBienDong: LoaiBienDongDiem.DOI_UU_DAI,
              soDiem: -diemSuDung,
              maSuKien: `redeem:${datVe.maDatVe}`,
            },
          });
        }

        await tx.chiTietDatVe.createMany({
          data: seatDetails.map((s) => ({
            maDatVe: datVe.maDatVe,
            maChuyen: dto.maChuyen,
            maGhe: s.maGhe,
            maTramLen: dto.maTramLen,
            maTramXuong: dto.maTramXuong,
            thuTuLen: fromStop.thuTuDung,
            thuTuXuong: toStop.thuTuDung,
            giaVe: s.giaVe,
          })),
        });
        const chiTietDatVes = await tx.chiTietDatVe.findMany({ where: { maDatVe: datVe.maDatVe } });
        return { ...datVe, chiTietDatVes };
      });

      this.seatEvents.emitSeatUpdated({
        maChuyen: dto.maChuyen,
        maGheList: uniqueSeats,
        status: 'HELD',
        thuTuLen: fromStop.thuTuDung,
        thuTuXuong: toStop.thuTuDung,
      });

      return {
        maDatVe: booking.maDatVe,
        maTokenGiuCho: booking.maTokenGiuCho,
        thoiHanThanhToan: booking.thoiHanThanhToan,
        tongTien: Number(booking.tongTien),
        chiTiet: booking.chiTietDatVes.map((ct) => ({
          maChiTiet: ct.maChiTiet,
          maGhe: ct.maGhe,
          giaVe: Number(ct.giaVe),
        })),
      };
    } catch (err) {
      await this.releaseLocksBestEffort(dto.maChuyen, acquired, fromStop.thuTuDung, toStop.thuTuDung, token);
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException({ code: 'SEAT_CONFLICT', message: 'Ghế đã được đặt' });
      }
      if ((err as { code?: string })?.code === '23P01') {
        throw new ConflictException({ code: 'SEAT_CONFLICT', message: 'Ghế đã có người đặt trên đoạn đường này' });
      }
      throw err;
    }
  }

  async createCounterBooking(dto: CounterBookingDto, actorId: string) {
    const uniqueSeats = [...new Set(dto.maGheList)];
    const trip = await this.prisma.chuyenXe.findUnique({
      where: { maChuyen: dto.maChuyen },
      include: {
        tuyen: { include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } } },
        xe: { include: { ghes: true } },
      },
    });
    if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe');
    if (trip.trangThai !== TrangThaiChuyenXe.MO_BAN) {
      throw new ConflictException({ code: 'TRIP_NOT_OPEN', message: 'Chuyến xe không ở trạng thái mở bán' });
    }

    const fromStop = trip.tuyen.tuyenTrams.find((s) => s.maTram === dto.maTramLen);
    const toStop = trip.tuyen.tuyenTrams.find((s) => s.maTram === dto.maTramXuong);
    if (!fromStop || !toStop || fromStop.thuTuDung >= toStop.thuTuDung) {
      throw new BadRequestException('Điểm đón/trả không hợp lệ');
    }

    const seatMap = new Map(trip.xe.ghes.map((g) => [g.maGhe, g]));
    for (const maGhe of uniqueSeats) {
      if (!seatMap.has(maGhe)) throw new BadRequestException(`Ghế ${maGhe} không thuộc xe của chuyến này`);
    }

    const token = randomUUID();
    const acquired: string[] = [];
    try {
      for (const maGhe of uniqueSeats) {
        const ok = await this.seatLock.acquire({
          maChuyen: dto.maChuyen,
          maGhe,
          thuTuLen: fromStop.thuTuDung,
          thuTuXuong: toStop.thuTuDung,
          token,
          ttlSeconds: 60,
        });
        if (!ok) {
          throw new ConflictException({
            code: 'SEAT_LOCKED',
            message: 'Ghế đang được giữ chỗ trực tuyến, không thể bán tại quầy',
          });
        }
        acquired.push(maGhe);
      }

      const stops = trip.tuyen.tuyenTrams.map((s) => ({
        thuTuDung: s.thuTuDung,
        giaTichLuyTuDau: Number(s.giaTichLuyTuDau),
      }));

      const result = await this.prisma.$transaction(async (tx) => {
        const now = new Date();
        // QA-022: Atomically expire stale holds using FOR UPDATE SKIP LOCKED
        await expireStaleHoldsInTx(tx, now, dto.maChuyen);

        const seatDetails = uniqueSeats.map((maGhe) => ({
          maGhe,
          giaVe: calculateSeatFare(
            Number(trip.giaVeCoBan),
            stops,
            fromStop.thuTuDung,
            toStop.thuTuDung,
            seatMap.get(maGhe)!.loaiGhe,
          ),
        }));
        const tongTien = seatDetails.reduce((sum, s) => sum + s.giaVe, 0);

        // QA-018: Resolve actual buyer deterministically — never pick a random customer with findFirst()
        const buyer = await this.resolveCounterCustomer(tx, dto.khachHang);

        const datVe = await tx.datVe.create({
          data: {
            maKhachHang: buyer.maKhachHang,
            maChuyen: dto.maChuyen,
            kenhBan: dto.kenhBan,
            tongTien,
            trangThai: TrangThaiDatVe.DA_THANH_TOAN,
            thoiHanThanhToan: now,
          },
        });
        await tx.chiTietDatVe.createMany({
          data: seatDetails.map((s) => ({
            maDatVe: datVe.maDatVe,
            maChuyen: dto.maChuyen,
            maGhe: s.maGhe,
            maTramLen: dto.maTramLen,
            maTramXuong: dto.maTramXuong,
            thuTuLen: fromStop.thuTuDung,
            thuTuXuong: toStop.thuTuDung,
            giaVe: s.giaVe,
            trangThai: TrangThaiChiTietDatVe.DA_THANH_TOAN,
          })),
        });
        const chiTietDatVes = await tx.chiTietDatVe.findMany({ where: { maDatVe: datVe.maDatVe } });

        await tx.thanhToan.create({
          data: {
            maDatVe: datVe.maDatVe,
            phuongThuc: dto.phuongThuc,
            soTien: tongTien,
            maGiaoDich: `COUNTER-${randomUUID()}`,
            trangThai: TrangThaiThanhToan.THANH_CONG,
            thoiGianThanhToan: now,
          },
        });

        await tx.hoaDon.create({
          data: {
            maDatVe: datVe.maDatVe,
            soHoaDon: `HD-${randomBytes(4).toString('hex').toUpperCase()}`,
            soTien: tongTien,
            trangThai: TrangThaiHoaDon.DA_LAP,
          },
        });

        const ves = [];
        for (const ct of chiTietDatVes) {
          const maVe = randomUUID();
          const ve = await tx.veXe.create({
            data: {
              maVe,
              maChiTiet: ct.maChiTiet,
              maQr: signTicketQr(maVe, dto.maChuyen),
              trangThai: TrangThaiVeXe.HIEU_LUC,
            },
          });
          ves.push(ve);
        }

        return { datVe, ves };
      });

      this.seatEvents.emitSeatUpdated({
        maChuyen: dto.maChuyen,
        maGheList: uniqueSeats,
        status: 'SOLD',
        thuTuLen: fromStop.thuTuDung,
        thuTuXuong: toStop.thuTuDung,
      });

      return {
        maDatVe: result.datVe.maDatVe,
        tongTien: Number(result.datVe.tongTien),
        ves: result.ves,
      };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException({ code: 'SEAT_CONFLICT', message: 'Ghế đã được đặt' });
      }
      if ((err as { code?: string })?.code === '23P01') {
        throw new ConflictException({ code: 'SEAT_CONFLICT', message: 'Ghế đã có người đặt trên đoạn đường này' });
      }
      throw err;
    } finally {
      await this.releaseLocksBestEffort(dto.maChuyen, acquired, fromStop.thuTuDung, toStop.thuTuDung, token);
    }
  }

  private async resolveCounterCustomer(tx: Prisma.TransactionClient, khachHang?: WalkInCustomerDto) {
    if (!khachHang) {
      const anonPhone = '0000000000';
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`khach_hang_phone:${anonPhone}`}))`;
      const existingAnon = await tx.khachHang.findFirst({
        where: { soDienThoai: anonPhone, maNguoiDung: null },
      });
      if (existingAnon) return existingAnon;
      return tx.khachHang.create({
        data: {
          maNguoiDung: null,
          hoTen: 'Khách vãng lai',
          soDienThoai: anonPhone,
        },
      });
    }

    const phone = normalizePhone(khachHang.soDienThoai);
    const trimmedName = khachHang.hoTen.trim();
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`khach_hang_phone:${phone}`}))`;

    const existingWalkIn = await tx.khachHang.findFirst({
      where: { soDienThoai: phone, maNguoiDung: null },
      orderBy: { maKhachHang: 'asc' },
    });
    if (existingWalkIn) {
      return existingWalkIn;
    }

    const existingRegistered = await tx.khachHang.findFirst({
      where: { soDienThoai: phone, maNguoiDung: { not: null } },
    });
    if (existingRegistered && normalizeName(existingRegistered.hoTen) === normalizeName(trimmedName)) {
      return existingRegistered;
    }

    return tx.khachHang.create({
      data: {
        maNguoiDung: null,
        hoTen: trimmedName,
        soDienThoai: phone,
        email: khachHang.email?.trim() || null,
      },
    });
  }

  async releaseHold(maDatVe: string, userId: string) {
    // QA-023: Lock DatVe row inside transaction and revalidate status BEFORE releasing Redis locks
    const txResult = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT ma_dat_ve FROM dat_ve WHERE ma_dat_ve = ${maDatVe}::uuid FOR UPDATE`;

      const datVe = await tx.datVe.findUnique({
        where: { maDatVe },
        include: { khachHang: true, chiTietDatVes: true },
      });
      if (!datVe) throw new NotFoundException('Không tìm thấy đơn giữ chỗ');
      if (datVe.khachHang && datVe.khachHang.maNguoiDung !== userId) {
        throw new ForbiddenException('Không có quyền hủy giữ chỗ của người khác');
      }
      if (datVe.trangThai !== TrangThaiDatVe.CHO_THANH_TOAN) {
        return { released: false as const, datVe };
      }

      await tx.datVe.update({
        where: { maDatVe },
        data: { trangThai: TrangThaiDatVe.DA_HUY },
      });
      await tx.chiTietDatVe.updateMany({
        where: { maDatVe, trangThai: TrangThaiChiTietDatVe.CHO_THANH_TOAN },
        data: { trangThai: TrangThaiChiTietDatVe.DA_HUY },
      });

      // QA-024: Close any linked positive-diff reschedule request waiting on this released hold
      await tx.yeuCauDoiHuy.updateMany({
        where: {
          maDatVeBu: maDatVe,
          trangThai: TrangThaiYeuCauDoiHuy.CHO_THANH_TOAN_BU,
        },
        data: { trangThai: TrangThaiYeuCauDoiHuy.TU_CHOI },
      });

      // QA-021: Refund reserved loyalty points atomically when hold is released
      if (datVe.diemSuDung > 0) {
        const redeemKey = `redeem:${datVe.maDatVe}`;
        const refundKey = `refund-redeem:${datVe.maDatVe}`;
        const [redeemed, refunded] = await Promise.all([
          tx.lichSuDiemThuong.findUnique({ where: { maSuKien: redeemKey } }),
          tx.lichSuDiemThuong.findUnique({ where: { maSuKien: refundKey } }),
        ]);
        if (redeemed && !refunded) {
          await tx.$executeRaw`SELECT ma_khach_hang FROM khach_hang WHERE ma_khach_hang = ${datVe.maKhachHang}::uuid FOR UPDATE`;
          await tx.khachHang.update({
            where: { maKhachHang: datVe.maKhachHang },
            data: { tongDiem: { increment: datVe.diemSuDung } },
          });
          await tx.lichSuDiemThuong.create({
            data: {
              maKhachHang: datVe.maKhachHang,
              maDatVe: datVe.maDatVe,
              loaiBienDong: LoaiBienDongDiem.DIEU_CHINH_HUY,
              soDiem: datVe.diemSuDung,
              maSuKien: refundKey,
            },
          });
        }
      }

      return { released: true as const, datVe };
    });

    if (!txResult.released) {
      return { maDatVe, trangThai: txResult.datVe.trangThai };
    }

    const { datVe } = txResult;
    if (datVe.maTokenGiuCho && datVe.chiTietDatVes.length > 0) {
      const { thuTuLen, thuTuXuong } = datVe.chiTietDatVes[0];
      await this.releaseLocksBestEffort(
        datVe.maChuyen,
        datVe.chiTietDatVes.map((c) => c.maGhe),
        thuTuLen,
        thuTuXuong,
        datVe.maTokenGiuCho,
      );
    }

    if (datVe.chiTietDatVes.length > 0) {
      this.seatEvents.emitSeatUpdated({
        maChuyen: datVe.maChuyen,
        maGheList: datVe.chiTietDatVes.map((c) => c.maGhe),
        status: 'RELEASED',
        thuTuLen: datVe.chiTietDatVes[0].thuTuLen,
        thuTuXuong: datVe.chiTietDatVes[0].thuTuXuong,
      });
    }

    return { maDatVe, trangThai: TrangThaiDatVe.DA_HUY };
  }
}
