import {
  BadRequestException,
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
import { PrismaService } from '../../config/db';
import { RabbitMqService } from '../../config/rabbitmq';
import { signTicketQr } from '../../lib/qr';
import { SeatEventsGateway } from '../../realtime/seat-events.gateway';
import { SeatLockService } from '../booking/seat-lock.service';
import { TicketPdfService } from '../tickets/ticket-pdf.service';
import { MockSandboxPaymentAdapter } from './mock-sandbox.adapter';
import { CreateCheckoutDto, PaymentWebhookDto } from './payments.dto';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adapter: MockSandboxPaymentAdapter,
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

  async handleWebhook(provider: string, rawPayload: Record<string, unknown>, signature: string) {
    if (provider.toUpperCase() !== 'SANDBOX') {
      throw new BadRequestException(`Unsupported payment provider: ${provider}`);
    }
    if (!this.adapter.verifyWebhookSignature(rawPayload, signature)) {
      throw new UnauthorizedException('Chữ ký webhook không hợp lệ');
    }

    const dto = rawPayload as unknown as PaymentWebhookDto;
    const existing = await this.prisma.thanhToan.findUnique({
      where: { maGiaoDich: dto.maGiaoDich },
    });
    if (
      existing &&
      (existing.trangThai === TrangThaiThanhToan.THANH_CONG || existing.trangThai === TrangThaiThanhToan.DOI_SOAT)
    ) {
      return { idempotent: true, status: existing.trangThai };
    }

    try {
      const txResult = await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT ma_dat_ve FROM dat_ve WHERE ma_dat_ve = ${dto.maDatVe}::uuid FOR UPDATE`;

        const existingInTx = await tx.thanhToan.findUnique({
          where: { maGiaoDich: dto.maGiaoDich },
        });
        if (
          existingInTx &&
          (existingInTx.trangThai === TrangThaiThanhToan.THANH_CONG ||
            existingInTx.trangThai === TrangThaiThanhToan.DOI_SOAT)
        ) {
          return { idempotent: true as const, status: existingInTx.trangThai };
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
        if (now > datVe.thoiHanThanhToan || datVe.trangThai !== TrangThaiDatVe.CHO_THANH_TOAN) {
          await tx.thanhToan.create({
            data: {
              maDatVe: datVe.maDatVe,
              phuongThuc: 'CHUYEN_KHOAN',
              soTien: dto.soTien,
              maGiaoDich: dto.maGiaoDich,
              trangThai: TrangThaiThanhToan.DOI_SOAT,
              thoiGianThanhToan: now,
            },
          });
          await tx.datVe.update({
            where: { maDatVe: datVe.maDatVe },
            data: { trangThai: TrangThaiDatVe.DOI_SOAT },
          });
          await tx.chiTietDatVe.updateMany({
            where: { maDatVe: datVe.maDatVe },
            data: { trangThai: TrangThaiChiTietDatVe.HET_HAN },
          });
          return {
            idempotent: false as const,
            status: 'DOI_SOAT' as const,
            datVe,
            issuedTickets: [] as Array<{ maVe: string; maQr: string; seatNumber: string; amountVnd: number }>,
          };
        }

        await tx.thanhToan.create({
          data: {
            maDatVe: datVe.maDatVe,
            phuongThuc: 'CHUYEN_KHOAN',
            soTien: dto.soTien,
            maGiaoDich: dto.maGiaoDich,
            trangThai: TrangThaiThanhToan.THANH_CONG,
            thoiGianThanhToan: now,
          },
        });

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
          where: { maDatVe: datVe.maDatVe },
          data: { trangThai: TrangThaiChiTietDatVe.DA_THANH_TOAN },
        });

        if (datVe.diemSuDung > 0) {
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
              maSuKien: `redeem:${datVe.maDatVe}`,
            },
          });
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

        // Complete any pending positive-diff reschedule (CHO_THANH_TOAN_BU) linked to this top-up booking
        if (issuedTickets.length === 1 && datVe.chiTietDatVes.length === 1) {
          const ct0 = datVe.chiTietDatVes[0];
          const pendingReschedule = await tx.yeuCauDoiHuy.findFirst({
            where: {
              trangThai: TrangThaiYeuCauDoiHuy.CHO_THANH_TOAN_BU,
              maChuyenMoi: datVe.maChuyen,
              maGheMoi: ct0.maGhe,
              ve: {
                trangThai: TrangThaiVeXe.HIEU_LUC,
                chiTiet: { datVe: { maKhachHang: datVe.maKhachHang } },
              },
            },
            include: { ve: true },
            orderBy: { thoiGian: 'desc' },
          });
          if (pendingReschedule) {
            await tx.veXe.update({
              where: { maVe: pendingReschedule.maVe },
              data: { trangThai: TrangThaiVeXe.DA_DOI },
            });
            await tx.chiTietDatVe.update({
              where: { maChiTiet: pendingReschedule.ve.maChiTiet },
              data: { trangThai: TrangThaiChiTietDatVe.DA_DOI },
            });
            await tx.yeuCauDoiHuy.update({
              where: { maYeuCau: pendingReschedule.maYeuCau },
              data: {
                trangThai: TrangThaiYeuCauDoiHuy.HOAN_TAT,
                maVeMoi: issuedTickets[0].maVe,
              },
            });
          }
        }

        return {
          idempotent: false as const,
          status: 'THANH_CONG' as const,
          datVe,
          issuedTickets,
        };
      });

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
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return { idempotent: true, status: 'THANH_CONG' };
      }
      throw err;
    }
  }
}
