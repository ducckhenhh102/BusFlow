import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  LoaiBienDongDiem,
  Prisma,
  TrangThaiChiTietDatVe,
  TrangThaiDatVe,
  TrangThaiHoaDon,
  TrangThaiThanhToan,
  TrangThaiVeXe,
  TrangThaiYeuCauDoiHuy,
} from '@prisma/client';
import { randomBytes, randomUUID } from 'crypto';
import { z } from 'zod';
import { PrismaService } from '../../config/db';
import { loadEnv } from '../../config/env';
import { RabbitMqService } from '../../config/rabbitmq';
import { signTicketQr } from '../../lib/qr';
import { busflowPaymentWebhooksTotal } from '../../observability/metrics';
import { SeatEventsGateway } from '../../realtime/seat-events.gateway';
import { SeatLockService } from '../booking/seat-lock.service';
import { TicketPdfService } from '../tickets/ticket-pdf.service';
import {
  PAYMENT_GATEWAY_ADAPTER,
  PaymentGatewayAdapter,
} from './payment-gateway.adapter';
import { MockSandboxPaymentAdapter } from './mock-sandbox.adapter';
import { CreateCheckoutDto } from './payments.dto';
import { JwtPayload } from '../rbac/perms';

const webhookPayloadSchema = z.object({
  maDatVe: z.string().uuid('maDatVe phải là UUID hợp lệ'),
  maGiaoDich: z.string().trim().min(1, 'maGiaoDich không được để trống').max(128),
  soTien: z.number().finite().positive('soTien phải là số dương'),
  trangThai: z.string().optional(),
});

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_GATEWAY_ADAPTER) private readonly adapter: PaymentGatewayAdapter,
    private readonly seatLock: SeatLockService,
    private readonly seatEvents: SeatEventsGateway,
    private readonly ticketPdf: TicketPdfService,
    private readonly rabbitMq: RabbitMqService,
  ) {}

  async createCheckout(dto: CreateCheckoutDto) {
    const datVe = await this.prisma.datVe.findUnique({ where: { maDatVe: dto.maDatVe } });
    if (!datVe) throw new NotFoundException('Không tìm thấy đơn đặt vé');
    if (datVe.trangThai !== TrangThaiDatVe.CHO_THANH_TOAN) {
      throw new BadRequestException('Đơn đặt vé không ở trạng thái chờ thanh toán');
    }
    return this.adapter.createCheckout({
      maDatVe: datVe.maDatVe,
      soTien: Number(datVe.tongTien),
      phuongThuc: dto.phuongThuc,
    });
  }

  async confirmSandboxCheckout(
    input: { maDatVe: string; maGiaoDich: string; trangThai?: 'THANH_CONG' | 'THAT_BAI' },
    user: JwtPayload,
  ) {
    const env = loadEnv();
    if (
      env.NODE_ENV === 'production' ||
      env.PAYMENT_MODE !== 'sandbox' ||
      !this.adapter.isSandbox ||
      !(this.adapter instanceof MockSandboxPaymentAdapter)
    ) {
      throw new ForbiddenException('Sandbox payment confirmation is disabled in this environment');
    }

    const datVe = await this.prisma.datVe.findUnique({ where: { maDatVe: input.maDatVe } });
    if (!datVe) {
      throw new NotFoundException('Không tìm thấy đơn đặt vé');
    }
    const isOwner = Boolean(user.maKhachHang && datVe.maKhachHang === user.maKhachHang);
    if (!isOwner && user.vaiTro !== 'ADMIN') {
      throw new ForbiddenException('Bạn không có quyền xác nhận đơn đặt vé này');
    }

    const payload: Record<string, unknown> = {
      maDatVe: datVe.maDatVe,
      maGiaoDich: input.maGiaoDich || `SBX-${randomUUID()}`,
      soTien: Number(datVe.tongTien),
      trangThai: input.trangThai === 'THAT_BAI' ? 'THAT_BAI' : 'THANH_CONG',
    };
    const signature = this.adapter.signPayload(payload);
    return this.handleWebhook('SANDBOX', payload, signature);
  }

  private async refundReservedPointsIfNeeded(
    tx: Prisma.TransactionClient,
    datVe: { maDatVe: string; maKhachHang: string; diemSuDung: number },
  ) {
    if (datVe.diemSuDung <= 0) return;
    const redeemKey = `redeem:${datVe.maDatVe}`;
    const refundKey = `refund-redeem:${datVe.maDatVe}`;
    const [redeemed, refunded] = await Promise.all([
      tx.lichSuDiemThuong.findUnique({ where: { maSuKien: redeemKey } }),
      tx.lichSuDiemThuong.findUnique({ where: { maSuKien: refundKey } }),
    ]);
    if (!redeemed || refunded) return;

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

  async handleWebhook(provider: string, rawPayload: Record<string, unknown>, signature: string) {
    const normalizedProvider = provider.toUpperCase();
    const env = loadEnv();
    if (env.NODE_ENV === 'production' && env.PAYMENT_MODE === 'live' && normalizedProvider === 'SANDBOX') {
      throw new ForbiddenException('SANDBOX webhook is disabled when PAYMENT_MODE=live in production');
    }
    if (normalizedProvider !== this.adapter.providerName) {
      throw new BadRequestException(`Unsupported payment provider: ${provider}`);
    }
    if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
      throw new BadRequestException('Payload webhook không hợp lệ');
    }
    if (!this.adapter.verifyWebhookSignature(rawPayload, signature)) {
      busflowPaymentWebhooksTotal.inc({ status: 'invalid_signature' });
      throw new UnauthorizedException('Chữ ký webhook không hợp lệ');
    }

    const parsed = webhookPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      busflowPaymentWebhooksTotal.inc({ status: 'invalid_payload' });
      throw new BadRequestException(
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      );
    }
    const dto = parsed.data;

    const outcome = this.adapter.parseWebhookOutcome(rawPayload);
    if (!outcome) {
      busflowPaymentWebhooksTotal.inc({ status: 'invalid_status' });
      throw new BadRequestException(`Trạng thái giao dịch không hợp lệ: ${String(rawPayload.trangThai)}`);
    }

    try {
      const txResult = await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT ma_dat_ve FROM dat_ve WHERE ma_dat_ve = ${dto.maDatVe}::uuid FOR UPDATE`;

        const existingInTx = await tx.thanhToan.findUnique({
          where: { maGiaoDich: dto.maGiaoDich },
        });
        if (existingInTx) {
          if (existingInTx.maDatVe !== dto.maDatVe) {
            throw new ConflictException('Mã giao dịch đã thuộc về một đơn đặt vé khác');
          }
          if (
            existingInTx.trangThai === TrangThaiThanhToan.THANH_CONG ||
            existingInTx.trangThai === TrangThaiThanhToan.DOI_SOAT ||
            existingInTx.trangThai === TrangThaiThanhToan.THAT_BAI
          ) {
            return { idempotent: true as const, status: existingInTx.trangThai };
          }
          if (existingInTx.trangThai === TrangThaiThanhToan.CHO_XU_LY && outcome === 'CHO_XU_LY') {
            return { idempotent: true as const, status: TrangThaiThanhToan.CHO_XU_LY };
          }
        }

        const datVe = await tx.datVe.findUnique({
          where: { maDatVe: dto.maDatVe },
          include: {
            chuyen: { include: { tuyen: true } },
            chiTietDatVes: { include: { ghe: true } },
          },
        });
        if (!datVe) throw new NotFoundException('Không tìm thấy đơn đặt vé');

        if (Number(dto.soTien) !== Number(datVe.tongTien)) {
          throw new BadRequestException('Số tiền thanh toán không khớp với đơn đặt vé');
        }

        const now = new Date();
        const jsonPayload = rawPayload as Prisma.InputJsonValue;

        const upsertPayment = async (
          trangThai: TrangThaiThanhToan,
          extraPayload?: Record<string, unknown>,
        ) => {
          const payloadToStore = (extraPayload ? { ...rawPayload, ...extraPayload } : jsonPayload) as Prisma.InputJsonValue;
          if (existingInTx) {
            return tx.thanhToan.update({
              where: { maThanhToan: existingInTx.maThanhToan },
              data: {
                trangThai,
                rawPayload: payloadToStore,
                thoiGianThanhToan: now,
              },
            });
          }
          return tx.thanhToan.create({
            data: {
              maDatVe: datVe.maDatVe,
              phuongThuc: 'CHUYEN_KHOAN',
              soTien: dto.soTien,
              maGiaoDich: dto.maGiaoDich,
              trangThai,
              rawPayload: payloadToStore,
              thoiGianThanhToan: now,
            },
          });
        };

        // QA-015: Pending or failed payment callbacks MUST NEVER issue tickets, invoices, loyalty, or downgrade paid bookings
        if (outcome === 'CHO_XU_LY') {
          await upsertPayment(TrangThaiThanhToan.CHO_XU_LY);
          return {
            idempotent: false as const,
            status: 'CHO_XU_LY' as const,
            datVe,
            issuedTickets: [] as Array<{ maVe: string; maQr: string; seatNumber: string; amountVnd: number }>,
          };
        }

        if (outcome === 'THAT_BAI') {
          await upsertPayment(TrangThaiThanhToan.THAT_BAI);
          return {
            idempotent: false as const,
            status: 'THAT_BAI' as const,
            datVe,
            issuedTickets: [] as Array<{ maVe: string; maQr: string; seatNumber: string; amountVnd: number }>,
          };
        }

        // QA-016: Booking is ALREADY paid (DA_THANH_TOAN) and a DIFFERENT transaction reference arrived.
        // Preserve confirmed booking, active seats, tickets, invoice, and revenue; isolate surplus payment into DOI_SOAT.
        if (datVe.trangThai === TrangThaiDatVe.DA_THANH_TOAN) {
          const surplusPayment = await upsertPayment(TrangThaiThanhToan.DOI_SOAT, {
            duplicateForPaidBooking: true,
          });
          await tx.nhatKyKiemToan.create({
            data: {
              maNguoiDung: null,
              hanhDong: 'DUPLICATE_PAYMENT_DOI_SOAT',
              doiTuong: 'ThanhToan',
              maDoiTuong: surplusPayment.maThanhToan,
              duLieuMoi: {
                maDatVe: datVe.maDatVe,
                maGiaoDich: dto.maGiaoDich,
                soTien: dto.soTien,
              },
            },
          });
          return {
            idempotent: false as const,
            status: 'DOI_SOAT' as const,
            duplicateForPaidBooking: true as const,
            datVe,
            issuedTickets: [] as Array<{ maVe: string; maQr: string; seatNumber: string; amountVnd: number }>,
          };
        }

        // Late, expired, cancelled, or already DOI_SOAT booking -> route to DOI_SOAT reconciliation without issuing tickets
        if (now > datVe.thoiHanThanhToan || datVe.trangThai !== TrangThaiDatVe.CHO_THANH_TOAN) {
          await upsertPayment(TrangThaiThanhToan.DOI_SOAT);
          if (datVe.trangThai !== TrangThaiDatVe.DOI_SOAT) {
            await tx.datVe.update({
              where: { maDatVe: datVe.maDatVe },
              data: { trangThai: TrangThaiDatVe.DOI_SOAT },
            });
          }
          await tx.chiTietDatVe.updateMany({
            where: {
              maDatVe: datVe.maDatVe,
              trangThai: TrangThaiChiTietDatVe.CHO_THANH_TOAN,
            },
            data: { trangThai: TrangThaiChiTietDatVe.HET_HAN },
          });
          await this.refundReservedPointsIfNeeded(tx, datVe);
          await tx.yeuCauDoiHuy.updateMany({
            where: {
              maDatVeBu: datVe.maDatVe,
              trangThai: TrangThaiYeuCauDoiHuy.CHO_THANH_TOAN_BU,
            },
            data: { trangThai: TrangThaiYeuCauDoiHuy.TU_CHOI },
          });
          return {
            idempotent: false as const,
            status: 'DOI_SOAT' as const,
            datVe,
            issuedTickets: [] as Array<{ maVe: string; maQr: string; seatNumber: string; amountVnd: number }>,
          };
        }

        // Valid on-time payment confirmation for CHO_THANH_TOAN booking
        await upsertPayment(TrangThaiThanhToan.THANH_CONG);

        await tx.hoaDon.create({
          data: {
            maDatVe: datVe.maDatVe,
            soHoaDon: `HD-${randomBytes(4).toString('hex').toUpperCase()}`,
            soTien: datVe.tongTien,
            trangThai: TrangThaiHoaDon.DA_LAP,
          },
        });

        await tx.datVe.update({
          where: { maDatVe: datVe.maDatVe },
          data: { trangThai: TrangThaiDatVe.DA_THANH_TOAN },
        });
        await tx.chiTietDatVe.updateMany({
          where: {
            maDatVe: datVe.maDatVe,
            trangThai: TrangThaiChiTietDatVe.CHO_THANH_TOAN,
          },
          data: { trangThai: TrangThaiChiTietDatVe.DA_THANH_TOAN },
        });

        // QA-021: Points are normally atomically reserved at createHold (`redeem:<maDatVe>`).
        // Only deduct here if a legacy/direct booking was not yet reserved, under row lock & non-negative guard.
        if (datVe.diemSuDung > 0) {
          const redeemKey = `redeem:${datVe.maDatVe}`;
          const alreadyRedeemed = await tx.lichSuDiemThuong.findUnique({
            where: { maSuKien: redeemKey },
          });
          if (!alreadyRedeemed) {
            await tx.$executeRaw`SELECT ma_khach_hang FROM khach_hang WHERE ma_khach_hang = ${datVe.maKhachHang}::uuid FOR UPDATE`;
            const kh = await tx.khachHang.findUniqueOrThrow({ where: { maKhachHang: datVe.maKhachHang } });
            if (kh.tongDiem >= datVe.diemSuDung) {
              await tx.khachHang.update({
                where: { maKhachHang: datVe.maKhachHang },
                data: { tongDiem: { decrement: datVe.diemSuDung } },
              });
              await tx.lichSuDiemThuong.create({
                data: {
                  maKhachHang: datVe.maKhachHang,
                  maDatVe: datVe.maDatVe,
                  loaiBienDong: LoaiBienDongDiem.DOI_UU_DAI,
                  soDiem: -datVe.diemSuDung,
                  maSuKien: redeemKey,
                },
              });
            } else {
              await tx.nhatKyKiemToan.create({
                data: {
                  maNguoiDung: null,
                  hanhDong: 'LOYALTY_REDEMPTION_SHORTFALL',
                  doiTuong: 'DatVe',
                  maDoiTuong: datVe.maDatVe,
                  duLieuMoi: {
                    maKhachHang: datVe.maKhachHang,
                    requestedPoints: datVe.diemSuDung,
                    availablePoints: kh.tongDiem,
                  },
                },
              });
            }
          }
        }

        const issuedTickets: Array<{ maVe: string; maQr: string; seatNumber: string; amountVnd: number }> = [];
        for (const ct of datVe.chiTietDatVes) {
          const maVe = randomUUID();
          const maQr = signTicketQr(maVe, datVe.maChuyen);
          await tx.veXe.create({
            data: {
              maVe,
              maChiTiet: ct.maChiTiet,
              maQr,
              trangThai: TrangThaiVeXe.HIEU_LUC,
            },
          });
          issuedTickets.push({
            maVe,
            maQr,
            seatNumber: ct.ghe.soGhe,
            amountVnd: Number(ct.giaVe),
          });
        }

        // QA-024: Complete reschedule ONLY when explicitly linked via unique FK `maDatVeBu`
        if (issuedTickets.length === 1) {
          const linkedReschedule = await tx.yeuCauDoiHuy.findUnique({
            where: { maDatVeBu: datVe.maDatVe },
            include: { ve: true },
          });
          if (linkedReschedule && linkedReschedule.trangThai === TrangThaiYeuCauDoiHuy.CHO_THANH_TOAN_BU) {
            await tx.$executeRaw`SELECT ma_ve FROM ve_xe WHERE ma_ve = ${linkedReschedule.maVe}::uuid FOR UPDATE`;
            const freshOldVe = await tx.veXe.findUnique({ where: { maVe: linkedReschedule.maVe } });
            if (freshOldVe && freshOldVe.trangThai === TrangThaiVeXe.HIEU_LUC) {
              await tx.veXe.update({
                where: { maVe: linkedReschedule.maVe },
                data: { trangThai: TrangThaiVeXe.DA_DOI },
              });
              await tx.chiTietDatVe.update({
                where: { maChiTiet: linkedReschedule.ve.maChiTiet },
                data: { trangThai: TrangThaiChiTietDatVe.DA_DOI },
              });
              await tx.yeuCauDoiHuy.update({
                where: { maYeuCau: linkedReschedule.maYeuCau },
                data: {
                  trangThai: TrangThaiYeuCauDoiHuy.HOAN_TAT,
                  maVeMoi: issuedTickets[0].maVe,
                },
              });
            }
          }
        }

        return {
          idempotent: false as const,
          status: 'THANH_CONG' as const,
          datVe,
          issuedTickets,
        };
      });

      busflowPaymentWebhooksTotal.inc({ status: txResult.status.toLowerCase() });

      if (txResult.idempotent) {
        return { idempotent: true, status: txResult.status };
      }

      if (txResult.status === 'THANH_CONG') {
        const { datVe, issuedTickets } = txResult;
        if (datVe.maTokenGiuCho && datVe.chiTietDatVes.length > 0) {
          const { thuTuLen, thuTuXuong } = datVe.chiTietDatVes[0];
          for (const ct of datVe.chiTietDatVes) {
            await this.seatLock
              .release({
                maChuyen: datVe.maChuyen,
                maGhe: ct.maGhe,
                thuTuLen,
                thuTuXuong,
                token: datVe.maTokenGiuCho,
              })
              .catch(() => undefined);
          }
          this.seatEvents.emitSeatUpdated({
            maChuyen: datVe.maChuyen,
            maGheList: datVe.chiTietDatVes.map((c) => c.maGhe),
            status: 'SOLD',
            thuTuLen,
            thuTuXuong,
          });
        }

        for (const t of issuedTickets) {
          await this.ticketPdf
            .generateAndUpload({
              maVe: t.maVe,
              maQr: t.maQr,
              routeLabel: datVe.chuyen.tuyen.maTuyenCode,
              seatNumber: t.seatNumber,
              departureIso: datVe.chuyen.gioKhoiHanh.toISOString(),
              amountVnd: t.amountVnd,
            })
            .catch(() => undefined);
        }

        await this.rabbitMq
          .publish('booking.confirmed', {
            eventId: randomUUID(),
            maDatVe: datVe.maDatVe,
            maKhachHang: datVe.maKhachHang,
            tongTien: Number(datVe.tongTien),
            soVe: issuedTickets.length,
          })
          .catch(() => undefined);
      }

      return {
        idempotent: false,
        status: txResult.status,
        issuedTickets: txResult.issuedTickets.map((t) => ({ maVe: t.maVe, maQr: t.maQr })),
      };
    } catch (err) {
      // QA-016: Only treat P2002 as idempotent replay when the exact maGiaoDich already exists for the same booking
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const existing = await this.prisma.thanhToan.findUnique({
          where: { maGiaoDich: dto.maGiaoDich },
        });
        if (existing && existing.maDatVe === dto.maDatVe) {
          return { idempotent: true, status: existing.trangThai };
        }
      }
      throw err;
    }
  }
}
