import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  KenhBan,
  LoaiChinhSach,
  LoaiHoanTien,
  LoaiYeuCauDoiHuy,
  Prisma,
  TrangThaiChiTietDatVe,
  TrangThaiChuyenXe,
  TrangThaiDatVe,
  TrangThaiHoanTien,
  TrangThaiThanhToan,
  TrangThaiVeXe,
  TrangThaiYeuCauDoiHuy,
  VaiTro,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../config/db';
import { RabbitMqService } from '../../config/rabbitmq';
import { calculateSeatFare } from '../../lib/pricing';
import { signTicketQr } from '../../lib/qr';
import { expireStaleHoldsInTx } from '../../queues/hold-expiry.cron';
import { SeatEventsGateway } from '../../realtime/seat-events.gateway';
import { activeSeatDetailWhere } from '../booking/booking.service';
import { SeatLockService } from '../booking/seat-lock.service';
import { MockSandboxPaymentAdapter } from '../payments/mock-sandbox.adapter';
import { AuditService } from '../rbac/audit.service';
import { JwtPayload } from '../rbac/perms';
import {
  CancelTicketDto,
  CreateReviewDto,
  DecisionAfterSalesDto,
  RescheduleTicketDto,
} from './after-sales.dto';
import { CancelPolicyConfig, evaluateCancelPolicy } from './policy-evaluator';

@Injectable()
export class AfterSalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seatLock: SeatLockService,
    private readonly seatEvents: SeatEventsGateway,
    private readonly paymentAdapter: MockSandboxPaymentAdapter,
    private readonly rabbitMq: RabbitMqService,
    private readonly audit: AuditService,
  ) {}

  private async loadCancelPolicy(): Promise<CancelPolicyConfig | undefined> {
    const row = await this.prisma.chinhSachHeThong.findFirst({
      where: { loaiChinhSach: LoaiChinhSach.HUY_DOI_VE, trangThai: 'HIEU_LUC' },
      orderBy: { hieuLucTu: 'desc' },
    });
    return (row?.cauHinhJson as CancelPolicyConfig | undefined) ?? undefined;
  }

  async listRequests(status?: TrangThaiYeuCauDoiHuy) {
    return this.prisma.yeuCauDoiHuy.findMany({
      where: status ? { trangThai: status } : {},
      include: {
        ve: {
          include: {
            chiTiet: {
              include: {
                ghe: true,
                datVe: { include: { khachHang: true, chuyen: { include: { tuyen: true } } } },
              },
            },
          },
        },
        hoanTiens: true,
      },
      orderBy: { thoiGian: 'desc' },
      take: 100,
    });
  }

  async cancelTicket(dto: CancelTicketDto, user: JwtPayload) {
    const ve = await this.prisma.veXe.findUnique({
      where: { maVe: dto.maVe },
      include: {
        chiTiet: {
          include: {
            datVe: {
              include: {
                khachHang: true,
                chuyen: true,
                chiTietDatVes: true,
                thanhToans: { where: { trangThai: TrangThaiThanhToan.THANH_CONG }, orderBy: { thoiGianThanhToan: 'desc' } },
              },
            },
          },
        },
      },
    });
    if (!ve) throw new NotFoundException('Không tìm thấy vé xe');
    if (user.vaiTro === VaiTro.HANH_KHACH && ve.chiTiet.datVe.khachHang.maNguoiDung !== user.sub) {
      throw new ForbiddenException('Không có quyền hủy vé của hành khách khác');
    }
    if (ve.trangThai !== TrangThaiVeXe.HIEU_LUC) {
      throw new ConflictException({
        code: 'TICKET_NOT_CANCELLABLE',
        message: 'Chỉ có thể hủy vé đang ở trạng thái HIEU_LUC',
      });
    }

    const datVe = ve.chiTiet.datVe;
    const hoursBefore = (datVe.chuyen.gioKhoiHanh.getTime() - Date.now()) / 3600000;
    const policyConfig = await this.loadCancelPolicy();
    const policy = evaluateCancelPolicy(hoursBefore, policyConfig);

    // Out-of-policy passenger request -> CSKH exception queue
    if (!policy.eligible && user.vaiTro === VaiTro.HANH_KHACH) {
      const yeuCau = await this.prisma.yeuCauDoiHuy.create({
        data: {
          maVe: ve.maVe,
          loaiYeuCau: LoaiYeuCauDoiHuy.HUY_VE,
          phiXuLy: Number(ve.chiTiet.giaVe),
          lyDo: dto.lyDo ?? 'Hủy ngoài khung thời gian chính sách',
          trangThai: TrangThaiYeuCauDoiHuy.CHO_XU_LY,
        },
      });
      return { yeuCau, hoanTien: null, requiresCskhApproval: true };
    }

    const ticketFare = Number(ve.chiTiet.giaVe);
    const totalGross = datVe.chiTietDatVes.reduce((sum, ct) => sum + Number(ct.giaVe), 0);
    const allocatedCashPaid =
      totalGross > 0 ? Math.round((Number(datVe.tongTien) * ticketFare) / totalGross) : ticketFare;
    const phiXuLy = Math.round((ticketFare * policy.feePercent) / 100);
    const refundAmount = Math.max(0, allocatedCashPaid - phiXuLy);
    const paidPayment = datVe.thanhToans[0];

    const txRes = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT ma_ve FROM ve_xe WHERE ma_ve = ${ve.maVe}::uuid FOR UPDATE`;
      const freshVe = await tx.veXe.findUniqueOrThrow({ where: { maVe: ve.maVe } });
      if (freshVe.trangThai !== TrangThaiVeXe.HIEU_LUC) {
        throw new ConflictException('Vé đã thay đổi trạng thái, không thể hủy');
      }

      await tx.veXe.update({ where: { maVe: ve.maVe }, data: { trangThai: TrangThaiVeXe.DA_HUY } });
      await tx.chiTietDatVe.update({
        where: { maChiTiet: ve.maChiTiet },
        data: { trangThai: TrangThaiChiTietDatVe.DA_HUY },
      });

      const remainingActive = await tx.chiTietDatVe.count({
        where: {
          maDatVe: datVe.maDatVe,
          trangThai: {
            in: [
              TrangThaiChiTietDatVe.CHO_THANH_TOAN,
              TrangThaiChiTietDatVe.DA_THANH_TOAN,
              TrangThaiChiTietDatVe.DA_LEN_XE,
            ],
          },
        },
      });
      if (remainingActive === 0) {
        await tx.datVe.update({
          where: { maDatVe: datVe.maDatVe },
          data: { trangThai: TrangThaiDatVe.DA_HUY },
        });
      }

      const yeuCau = await tx.yeuCauDoiHuy.create({
        data: {
          maVe: ve.maVe,
          loaiYeuCau: LoaiYeuCauDoiHuy.HUY_VE,
          phiXuLy,
          lyDo: dto.lyDo,
          trangThai: TrangThaiYeuCauDoiHuy.HOAN_TAT,
          maNguoiXuLy: user.sub,
        },
      });

      let hoanTien = null;
      if (paidPayment && refundAmount > 0) {
        hoanTien = await tx.hoanTien.create({
          data: {
            maDatVe: datVe.maDatVe,
            maYeuCau: yeuCau.maYeuCau,
            maThanhToan: paidPayment.maThanhToan,
            loaiHoan: LoaiHoanTien.HUY_VE,
            soTien: refundAmount,
            trangThai: TrangThaiHoanTien.CHO_HOAN,
          },
        });
      }
      return { yeuCau, hoanTien };
    });

    this.seatEvents.emitSeatUpdated({
      maChuyen: ve.chiTiet.maChuyen,
      maGheList: [ve.chiTiet.maGhe],
      status: 'RELEASED',
      thuTuLen: ve.chiTiet.thuTuLen,
      thuTuXuong: ve.chiTiet.thuTuXuong,
    });

    let finalHoanTien = txRes.hoanTien;
    if (finalHoanTien && paidPayment) {
      const gw = await this.paymentAdapter.requestRefund({
        maGiaoDich: paidPayment.maGiaoDich,
        soTien: refundAmount,
        lyDo: dto.lyDo,
      });
      finalHoanTien = await this.prisma.hoanTien.update({
        where: { maHoanTien: finalHoanTien.maHoanTien },
        data: {
          maGiaoDichHoan: gw.status === 'LOI' ? null : gw.maGiaoDichHoan,
          trangThai: gw.status as TrangThaiHoanTien,
          lyDoLoi: gw.status === 'LOI' ? 'Cổng thanh toán từ chối hoặc lỗi mạng khi hoàn tiền' : null,
        },
      });
    }

    await this.rabbitMq
      .publish('ticket.cancelled', {
        eventId: randomUUID(),
        maVe: ve.maVe,
        maDatVe: datVe.maDatVe,
        maKhachHang: datVe.maKhachHang,
        ticketFare,
      })
      .catch(() => undefined);

    if (finalHoanTien) {
      await this.rabbitMq
        .publish('refund.updated', {
          eventId: randomUUID(),
          maHoanTien: finalHoanTien.maHoanTien,
          maDatVe: datVe.maDatVe,
          maNguoiDung: datVe.khachHang.maNguoiDung,
          lienHe: datVe.khachHang.soDienThoai,
          soTien: Number(finalHoanTien.soTien),
          trangThai: finalHoanTien.trangThai,
        })
        .catch(() => undefined);
    }

    return { yeuCau: txRes.yeuCau, hoanTien: finalHoanTien };
  }

  async rescheduleTicket(dto: RescheduleTicketDto, user: JwtPayload) {
    const ve = await this.prisma.veXe.findUnique({
      where: { maVe: dto.maVe },
      include: {
        chiTiet: {
          include: {
            datVe: {
              include: {
                khachHang: true,
                chuyen: true,
                thanhToans: { where: { trangThai: TrangThaiThanhToan.THANH_CONG }, orderBy: { thoiGianThanhToan: 'desc' } },
              },
            },
          },
        },
      },
    });
    if (!ve) throw new NotFoundException('Không tìm thấy vé xe');
    if (user.vaiTro === VaiTro.HANH_KHACH && ve.chiTiet.datVe.khachHang.maNguoiDung !== user.sub) {
      throw new ForbiddenException('Không có quyền đổi vé của hành khách khác');
    }
    if (ve.trangThai !== TrangThaiVeXe.HIEU_LUC) {
      throw new ConflictException('Chỉ có thể đổi vé đang ở trạng thái HIEU_LUC');
    }

    const targetTrip = await this.prisma.chuyenXe.findUnique({
      where: { maChuyen: dto.maChuyenMoi },
      include: {
        tuyen: { include: { tuyenTrams: { orderBy: { thuTuDung: 'asc' } } } },
        xe: { include: { ghes: true } },
      },
    });
    if (!targetTrip) throw new NotFoundException('Không tìm thấy chuyến xe mới');
    if (targetTrip.trangThai !== TrangThaiChuyenXe.MO_BAN) {
      throw new ConflictException('Chuyến xe mới không ở trạng thái mở bán');
    }

    const fromStop = targetTrip.tuyen.tuyenTrams.find((s) => s.maTram === dto.maTramLenMoi);
    const toStop = targetTrip.tuyen.tuyenTrams.find((s) => s.maTram === dto.maTramXuongMoi);
    if (!fromStop || !toStop || fromStop.thuTuDung >= toStop.thuTuDung) {
      throw new BadRequestException('Trạm đón/trả mới không hợp lệ');
    }
    const targetSeat = targetTrip.xe.ghes.find((g) => g.maGhe === dto.maGheMoi);
    if (!targetSeat) throw new BadRequestException('Ghế mới không thuộc xe của chuyến mới');

    const lockToken = randomUUID();
    const locked = await this.seatLock.acquire({
      maChuyen: dto.maChuyenMoi,
      maGhe: dto.maGheMoi,
      thuTuLen: fromStop.thuTuDung,
      thuTuXuong: toStop.thuTuDung,
      token: lockToken,
      ttlSeconds: 600,
    });
    if (!locked) {
      throw new ConflictException({ code: 'SEAT_LOCKED', message: 'Ghế mới đang được giữ bởi người khác' });
    }

    try {
      const stops = targetTrip.tuyen.tuyenTrams.map((s) => ({
        thuTuDung: s.thuTuDung,
        giaTichLuyTuDau: Number(s.giaTichLuyTuDau),
      }));
      const newFare = calculateSeatFare(
        Number(targetTrip.giaVeCoBan),
        stops,
        fromStop.thuTuDung,
        toStop.thuTuDung,
        targetSeat.loaiGhe,
      );
      const oldFare = Number(ve.chiTiet.giaVe);
      const netDiff = newFare - oldFare;

      // Positive diff -> hold new seat and wait for top-up webhook; old ticket remains HIEU_LUC
      if (netDiff > 0) {
        const now = new Date();
        const result = await this.prisma.$transaction(async (tx) => {
          await expireStaleHoldsInTx(tx, now, dto.maChuyenMoi);

          await tx.$executeRaw`SELECT ma_ve FROM ve_xe WHERE ma_ve = ${ve.maVe}::uuid FOR UPDATE`;
          const freshVe = await tx.veXe.findUniqueOrThrow({ where: { maVe: ve.maVe } });
          if (freshVe.trangThai !== TrangThaiVeXe.HIEU_LUC) {
            throw new ConflictException('Vé không còn hiệu lực để đổi');
          }

          const existingPending = await tx.yeuCauDoiHuy.findFirst({
            where: {
              maVe: ve.maVe,
              trangThai: TrangThaiYeuCauDoiHuy.CHO_THANH_TOAN_BU,
            },
          });
          if (existingPending) {
            throw new ConflictException('Vé này đang có yêu cầu đổi chuyến chờ thanh toán bù');
          }

          const conflict = await tx.chiTietDatVe.findFirst({
            where: {
              maChuyen: dto.maChuyenMoi,
              maGhe: dto.maGheMoi,
              thuTuLen: { lt: toStop.thuTuDung },
              thuTuXuong: { gt: fromStop.thuTuDung },
              ...activeSeatDetailWhere(now),
            },
          });
          if (conflict) {
            throw new ConflictException({ code: 'SEAT_UNAVAILABLE', message: 'Ghế mới đã có người đặt' });
          }
          const topUpDatVe = await tx.datVe.create({
            data: {
              maKhachHang: ve.chiTiet.datVe.maKhachHang,
              maChuyen: dto.maChuyenMoi,
              kenhBan: KenhBan.TRUC_TUYEN,
              tongTien: netDiff,
              trangThai: TrangThaiDatVe.CHO_THANH_TOAN,
              maTokenGiuCho: lockToken,
              thoiHanThanhToan: new Date(now.getTime() + 600 * 1000),
            },
          });
          await tx.chiTietDatVe.create({
            data: {
              maDatVe: topUpDatVe.maDatVe,
              maChuyen: dto.maChuyenMoi,
              maGhe: dto.maGheMoi,
              maTramLen: dto.maTramLenMoi,
              maTramXuong: dto.maTramXuongMoi,
              thuTuLen: fromStop.thuTuDung,
              thuTuXuong: toStop.thuTuDung,
              giaVe: newFare,
              trangThai: TrangThaiChiTietDatVe.CHO_THANH_TOAN,
            },
          });
          const yeuCau = await tx.yeuCauDoiHuy.create({
            data: {
              maVe: ve.maVe,
              loaiYeuCau: LoaiYeuCauDoiHuy.DOI_CHUYEN,
              chenhLechGia: netDiff,
              maChuyenMoi: dto.maChuyenMoi,
              maGheMoi: dto.maGheMoi,
              maTramLenMoi: dto.maTramLenMoi,
              maTramXuongMoi: dto.maTramXuongMoi,
              maDatVeBu: topUpDatVe.maDatVe,
              lyDo: dto.lyDo,
              trangThai: TrangThaiYeuCauDoiHuy.CHO_THANH_TOAN_BU,
            },
          });
          return { yeuCau, topUpDatVe };
        });

        this.seatEvents.emitSeatUpdated({
          maChuyen: dto.maChuyenMoi,
          maGheList: [dto.maGheMoi],
          status: 'HELD',
          thuTuLen: fromStop.thuTuDung,
          thuTuXuong: toStop.thuTuDung,
        });

        const checkout = await this.paymentAdapter.createCheckout({
          maDatVe: result.topUpDatVe.maDatVe,
          soTien: netDiff,
          phuongThuc: 'SANDBOX',
        });
        return {
          yeuCau: result.yeuCau,
          topUpDatVeId: result.topUpDatVe.maDatVe,
          topUpCheckoutUrl: checkout.paymentUrl,
        };
      }

      // Zero or negative diff -> atomic swap in 1 transaction
      const now = new Date();
      const swapRes = await this.prisma.$transaction(async (tx) => {
        await expireStaleHoldsInTx(tx, now, dto.maChuyenMoi);

        await tx.$executeRaw`SELECT ma_ve FROM ve_xe WHERE ma_ve = ${ve.maVe}::uuid FOR UPDATE`;
        const freshVe = await tx.veXe.findUniqueOrThrow({ where: { maVe: ve.maVe } });
        if (freshVe.trangThai !== TrangThaiVeXe.HIEU_LUC) {
          throw new ConflictException('Vé không còn hiệu lực để đổi');
        }

        const conflict = await tx.chiTietDatVe.findFirst({
          where: {
            maChuyen: dto.maChuyenMoi,
            maGhe: dto.maGheMoi,
            thuTuLen: { lt: toStop.thuTuDung },
            thuTuXuong: { gt: fromStop.thuTuDung },
            ...activeSeatDetailWhere(now),
          },
        });
        if (conflict) {
          throw new ConflictException({ code: 'SEAT_UNAVAILABLE', message: 'Ghế mới đã có người đặt' });
        }

        await tx.veXe.update({ where: { maVe: ve.maVe }, data: { trangThai: TrangThaiVeXe.DA_DOI } });
        await tx.chiTietDatVe.update({
          where: { maChiTiet: ve.maChiTiet },
          data: { trangThai: TrangThaiChiTietDatVe.DA_DOI },
        });

        const newDatVe = await tx.datVe.create({
          data: {
            maKhachHang: ve.chiTiet.datVe.maKhachHang,
            maChuyen: dto.maChuyenMoi,
            kenhBan: ve.chiTiet.datVe.kenhBan,
            tongTien: newFare,
            trangThai: TrangThaiDatVe.DA_THANH_TOAN,
            thoiHanThanhToan: new Date(),
          },
        });
        const newCt = await tx.chiTietDatVe.create({
          data: {
            maDatVe: newDatVe.maDatVe,
            maChuyen: dto.maChuyenMoi,
            maGhe: dto.maGheMoi,
            maTramLen: dto.maTramLenMoi,
            maTramXuong: dto.maTramXuongMoi,
            thuTuLen: fromStop.thuTuDung,
            thuTuXuong: toStop.thuTuDung,
            giaVe: newFare,
            trangThai: TrangThaiChiTietDatVe.DA_THANH_TOAN,
          },
        });
        const newMaVe = randomUUID();
        const veMoi = await tx.veXe.create({
          data: {
            maVe: newMaVe,
            maChiTiet: newCt.maChiTiet,
            maQr: signTicketQr(newMaVe, dto.maChuyenMoi),
            trangThai: TrangThaiVeXe.HIEU_LUC,
          },
        });

        const yeuCau = await tx.yeuCauDoiHuy.create({
          data: {
            maVe: ve.maVe,
            loaiYeuCau: LoaiYeuCauDoiHuy.DOI_CHUYEN,
            chenhLechGia: netDiff,
            maChuyenMoi: dto.maChuyenMoi,
            maGheMoi: dto.maGheMoi,
            maTramLenMoi: dto.maTramLenMoi,
            maTramXuongMoi: dto.maTramXuongMoi,
            maVeMoi: veMoi.maVe,
            lyDo: dto.lyDo,
            trangThai: TrangThaiYeuCauDoiHuy.HOAN_TAT,
            maNguoiXuLy: user.sub,
          },
        });

        let hoanTien = null;
        const paidPayment = ve.chiTiet.datVe.thanhToans[0];
        if (netDiff < 0 && paidPayment) {
          hoanTien = await tx.hoanTien.create({
            data: {
              maDatVe: ve.chiTiet.datVe.maDatVe,
              maYeuCau: yeuCau.maYeuCau,
              maThanhToan: paidPayment.maThanhToan,
              loaiHoan: LoaiHoanTien.DOI_CHUYEN_CHENH_LECH,
              soTien: Math.abs(netDiff),
              trangThai: TrangThaiHoanTien.CHO_HOAN,
            },
          });
        }
        return { yeuCau, veMoi, hoanTien, paidPayment };
      });

      await this.seatLock
        .release({
          maChuyen: dto.maChuyenMoi,
          maGhe: dto.maGheMoi,
          thuTuLen: fromStop.thuTuDung,
          thuTuXuong: toStop.thuTuDung,
          token: lockToken,
        })
        .catch(() => undefined);

      this.seatEvents.emitSeatUpdated({
        maChuyen: ve.chiTiet.maChuyen,
        maGheList: [ve.chiTiet.maGhe],
        status: 'RELEASED',
        thuTuLen: ve.chiTiet.thuTuLen,
        thuTuXuong: ve.chiTiet.thuTuXuong,
      });
      this.seatEvents.emitSeatUpdated({
        maChuyen: dto.maChuyenMoi,
        maGheList: [dto.maGheMoi],
        status: 'SOLD',
        thuTuLen: fromStop.thuTuDung,
        thuTuXuong: toStop.thuTuDung,
      });

      let finalHoanTien = swapRes.hoanTien;
      if (finalHoanTien && swapRes.paidPayment) {
        const gw = await this.paymentAdapter.requestRefund({
          maGiaoDich: swapRes.paidPayment.maGiaoDich,
          soTien: Number(finalHoanTien.soTien),
          lyDo: 'Hoàn chênh lệch đổi chuyến',
        });
        finalHoanTien = await this.prisma.hoanTien.update({
          where: { maHoanTien: finalHoanTien.maHoanTien },
          data: {
            maGiaoDichHoan: gw.status === 'LOI' ? null : gw.maGiaoDichHoan,
            trangThai: gw.status as TrangThaiHoanTien,
            lyDoLoi: gw.status === 'LOI' ? 'Lỗi hoàn chênh lệch qua cổng thanh toán' : null,
          },
        });
      }

      return { yeuCau: swapRes.yeuCau, veMoi: swapRes.veMoi, hoanTien: finalHoanTien };
    } catch (err) {
      await this.seatLock
        .release({
          maChuyen: dto.maChuyenMoi,
          maGhe: dto.maGheMoi,
          thuTuLen: fromStop.thuTuDung,
          thuTuXuong: toStop.thuTuDung,
          token: lockToken,
        })
        .catch(() => undefined);

      this.seatEvents.emitSeatUpdated({
        maChuyen: ve.chiTiet.maChuyen,
        maGheList: [ve.chiTiet.maGhe],
        status: 'RELEASED',
        thuTuLen: ve.chiTiet.thuTuLen,
        thuTuXuong: ve.chiTiet.thuTuXuong,
      });
      this.seatEvents.emitSeatUpdated({
        maChuyen: dto.maChuyenMoi,
        maGheList: [dto.maGheMoi],
        status: 'SOLD',
        thuTuLen: fromStop.thuTuDung,
        thuTuXuong: toStop.thuTuDung,
      });
      if ((err as { code?: string })?.code === '23P01') {
        throw new ConflictException({ code: 'SEAT_UNAVAILABLE', message: 'Ghế mới đã có người đặt' });
      }
      throw err;
    }
  }

  async decideRequest(maYeuCau: string, dto: DecisionAfterSalesDto, actorId: string) {
    const yc = await this.prisma.yeuCauDoiHuy.findUnique({ where: { maYeuCau } });
    if (!yc) throw new NotFoundException('Không tìm thấy yêu cầu đổi/hủy');
    if (yc.trangThai !== TrangThaiYeuCauDoiHuy.CHO_XU_LY) {
      throw new ConflictException('Yêu cầu không còn ở trạng thái chờ xử lý');
    }
    const nextStatus =
      dto.decision === 'APPROVE' ? TrangThaiYeuCauDoiHuy.DA_DUYET : TrangThaiYeuCauDoiHuy.TU_CHOI;
    const updated = await this.prisma.yeuCauDoiHuy.update({
      where: { maYeuCau },
      data: {
        trangThai: nextStatus,
        maNguoiXuLy: actorId,
        lyDo: dto.lyDo ?? yc.lyDo,
      },
    });
    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: `AFTER_SALES_${dto.decision}`,
      doiTuong: 'YeuCauDoiHuy',
      maDoiTuong: maYeuCau,
      duLieuMoi: { trangThai: nextStatus },
    });
    return updated;
  }

  async retryRefund(maHoanTien: string, actorId: string) {
    const ht = await this.prisma.hoanTien.findUnique({
      where: { maHoanTien },
      include: { thanhToan: true },
    });
    if (!ht) throw new NotFoundException('Không tìm thấy bản ghi hoàn tiền');
    if (ht.trangThai === TrangThaiHoanTien.THANH_CONG) {
      return ht;
    }
    const gw = await this.paymentAdapter.requestRefund({
      maGiaoDich: ht.thanhToan.maGiaoDich,
      soTien: Number(ht.soTien),
      lyDo: 'Retry hoàn tiền kế toán',
    });
    const updated = await this.prisma.hoanTien.update({
      where: { maHoanTien },
      data: {
        maGiaoDichHoan: gw.status === 'LOI' ? null : gw.maGiaoDichHoan,
        trangThai: gw.status as TrangThaiHoanTien,
        lyDoLoi: gw.status === 'LOI' ? 'Retry hoàn tiền thất bại' : null,
      },
    });
    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'RETRY_REFUND',
      doiTuong: 'HoanTien',
      maDoiTuong: maHoanTien,
      duLieuMoi: { trangThai: updated.trangThai },
    });
    return updated;
  }

  async createReview(dto: CreateReviewDto, userId: string) {
    const ve = await this.prisma.veXe.findUnique({
      where: { maVe: dto.maVe },
      include: {
        chiTiet: {
          include: {
            datVe: { include: { khachHang: true, chuyen: true } },
          },
        },
      },
    });
    if (!ve) throw new NotFoundException('Không tìm thấy vé xe');
    if (ve.chiTiet.datVe.khachHang.maNguoiDung !== userId) {
      throw new ForbiddenException('Chỉ hành khách sở hữu vé mới có thể đánh giá');
    }
    if (ve.chiTiet.datVe.chuyen.trangThai !== TrangThaiChuyenXe.HOAN_THANH) {
      throw new BadRequestException('Chỉ được đánh giá sau khi chuyến xe đã hoàn thành');
    }

    try {
      return await this.prisma.danhGia.create({
        data: {
          maVe: dto.maVe,
          soSao: dto.soSao,
          noiDung: dto.noiDung,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Vé này đã được đánh giá trước đó');
      }
      throw err;
    }
  }

  async getTripReviews(maChuyen: string) {
    return this.prisma.danhGia.findMany({
      where: { ve: { chiTiet: { maChuyen } } },
      include: { ve: { include: { chiTiet: { include: { datVe: { include: { khachHang: true } } } } } } },
      orderBy: { ngayDanhGia: 'desc' },
    });
  }
}
