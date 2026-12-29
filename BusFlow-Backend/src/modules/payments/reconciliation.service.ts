import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  LoaiHoanTien,
  Prisma,
  TrangThaiDatVe,
  TrangThaiHoanTien,
  TrangThaiThanhToan,
} from '@prisma/client';
import { PrismaService } from '../../config/db';
import { AuditService } from '../rbac/audit.service';
import {
  PAYMENT_GATEWAY_ADAPTER,
  PaymentGatewayAdapter,
} from './payment-gateway.adapter';

@Injectable()
export class ReconciliationService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_GATEWAY_ADAPTER) private readonly adapter: PaymentGatewayAdapter,
    private readonly audit: AuditService,
  ) {}

  async listReconciliationQueue() {
    const [doiSoatBookings, pendingOrFailedRefunds] = await Promise.all([
      this.prisma.datVe.findMany({
        where: {
          OR: [
            { trangThai: TrangThaiDatVe.DOI_SOAT },
            { thanhToans: { some: { trangThai: TrangThaiThanhToan.DOI_SOAT } } },
          ],
        },
        include: {
          khachHang: true,
          chuyen: { include: { tuyen: true } },
          thanhToans: true,
          hoanTiens: true,
        },
        orderBy: { thoiGianDat: 'desc' },
      }),
      this.prisma.hoanTien.findMany({
        where: { trangThai: { in: [TrangThaiHoanTien.LOI, TrangThaiHoanTien.CHO_HOAN] } },
        include: { datVe: { include: { khachHang: true } }, thanhToan: true },
        orderBy: { thoiGianCapNhat: 'desc' },
      }),
    ]);

    return { doiSoatBookings, pendingOrFailedRefunds };
  }

  /**
   * QA-027: Two-phase atomic refund claim for DOI_SOAT payments.
   * Phase 1 (short DB transaction): locks ThanhToan FOR UPDATE, verifies budget and absence of any
   * in-flight (CHO_HOAN) or completed (THANH_CONG) refund, and atomically claims CHO_HOAN with a
   * stable idempotency key (`doi-soat:<maThanhToan>`).
   * Phase 2 (outside DB transaction): invokes payment gateway with idempotencyKey; on timeout/crash
   * keeps CHO_HOAN + TIMEOUT_OR_UNKNOWN so concurrent/retry requests cannot double-refund.
   */
  async refundDoiSoat(maDatVe: string, lyDo: string, actorId: string) {
    let claim: {
      maHoanTien: string;
      maThanhToan: string;
      maGiaoDich: string;
      soTien: number;
      idempotencyKey: string;
    };

    try {
      claim = await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT ma_dat_ve FROM dat_ve WHERE ma_dat_ve = ${maDatVe}::uuid FOR UPDATE`;

        const datVe = await tx.datVe.findUnique({
          where: { maDatVe },
          include: {
            thanhToans: {
              where: { trangThai: TrangThaiThanhToan.DOI_SOAT },
              orderBy: { thoiGianThanhToan: 'desc' },
            },
          },
        });
        if (!datVe) throw new NotFoundException('Không tìm thấy đơn đặt vé đối soát');
        if (datVe.thanhToans.length === 0) {
          throw new ConflictException('Không tìm thấy giao dịch thanh toán DOI_SOAT tương ứng');
        }

        // Lock all DOI_SOAT payment rows in deterministic order to serialize multi-instance callers
        let selectedPayment: (typeof datVe.thanhToans)[number] | null = null;
        let existingFailedRow: { maHoanTien: string; maYeuCauHoan: string | null } | null = null;
        let anyInFlight = false;
        let anyCompleted = false;

        for (const p of datVe.thanhToans) {
          await tx.$executeRaw`SELECT ma_thanh_toan FROM thanh_toan WHERE ma_thanh_toan = ${p.maThanhToan}::uuid FOR UPDATE`;

          const existingRefunds = await tx.hoanTien.findMany({
            where: { maThanhToan: p.maThanhToan },
            orderBy: { thoiGianCapNhat: 'desc' },
          });

          const doiSoatRefunds = existingRefunds.filter(
            (h) => h.loaiHoan === LoaiHoanTien.DOI_SOAT_DEN_MUON,
          );
          if (doiSoatRefunds.some((h) => h.trangThai === TrangThaiHoanTien.THANH_CONG)) {
            anyCompleted = true;
            continue;
          }
          if (doiSoatRefunds.some((h) => h.trangThai === TrangThaiHoanTien.CHO_HOAN)) {
            anyInFlight = true;
            continue;
          }

          // Enforce total refund budget on this payment transaction
          const reservedOrCompleted = existingRefunds
            .filter(
              (h) =>
                h.trangThai === TrangThaiHoanTien.CHO_HOAN ||
                h.trangThai === TrangThaiHoanTien.THANH_CONG,
            )
            .reduce((sum, h) => sum + Number(h.soTien), 0);
          const remainingBudget = Number(p.soTien) - reservedOrCompleted;
          if (remainingBudget < Number(p.soTien)) {
            throw new ConflictException('Tổng số tiền hoàn vượt quá số tiền hợp lệ của giao dịch');
          }

          selectedPayment = p;
          const failed = doiSoatRefunds.find((h) => h.trangThai === TrangThaiHoanTien.LOI);
          existingFailedRow = failed
            ? { maHoanTien: failed.maHoanTien, maYeuCauHoan: failed.maYeuCauHoan }
            : null;
          break;
        }

        if (!selectedPayment) {
          if (anyInFlight) {
            throw new ConflictException(
              'Giao dịch DOI_SOAT này đang được xử lý hoàn tiền hoặc chờ đối soát trạng thái',
            );
          }
          if (anyCompleted) {
            throw new ConflictException('Giao dịch DOI_SOAT này đã được hoàn tiền thành công');
          }
          throw new ConflictException('Không tìm thấy giao dịch thanh toán DOI_SOAT hợp lệ để hoàn tiền');
        }

        const soTien = Number(selectedPayment.soTien);
        const idempotencyKey = existingFailedRow?.maYeuCauHoan || `doi-soat:${selectedPayment.maThanhToan}`;

        let claimedId: string;
        if (existingFailedRow) {
          const updated = await tx.hoanTien.updateMany({
            where: {
              maHoanTien: existingFailedRow.maHoanTien,
              trangThai: TrangThaiHoanTien.LOI,
            },
            data: {
              trangThai: TrangThaiHoanTien.CHO_HOAN,
              maYeuCauHoan: idempotencyKey,
              lyDoLoi: null,
            },
          });
          if (updated.count !== 1) {
            throw new ConflictException('Giao dịch hoàn tiền đã được luồng khác tiếp nhận xử lý');
          }
          claimedId = existingFailedRow.maHoanTien;
        } else {
          const created = await tx.hoanTien.create({
            data: {
              maDatVe: datVe.maDatVe,
              maYeuCau: null,
              maThanhToan: selectedPayment.maThanhToan,
              loaiHoan: LoaiHoanTien.DOI_SOAT_DEN_MUON,
              maYeuCauHoan: idempotencyKey,
              soTien,
              trangThai: TrangThaiHoanTien.CHO_HOAN,
            },
          });
          claimedId = created.maHoanTien;
        }

        return {
          maHoanTien: claimedId,
          maThanhToan: selectedPayment.maThanhToan,
          maGiaoDich: selectedPayment.maGiaoDich,
          soTien,
          idempotencyKey,
        };
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Giao dịch DOI_SOAT này đang được xử lý hoặc đã hoàn tiền');
      }
      throw err;
    }

    // Phase 2: External gateway network call OUTSIDE DB transaction
    let gw: Awaited<ReturnType<PaymentGatewayAdapter['requestRefund']>>;
    try {
      gw = await this.adapter.requestRefund({
        maGiaoDich: claim.maGiaoDich,
        soTien: claim.soTien,
        lyDo,
        idempotencyKey: claim.idempotencyKey,
      });
    } catch (err) {
      // Timeout / network / crash uncertainty: DO NOT mark LOI automatically — keep CHO_HOAN for inquiry/reconciliation
      const reason = `TIMEOUT_OR_UNKNOWN: ${(err as Error).message}`;
      await this.prisma.hoanTien.updateMany({
        where: { maHoanTien: claim.maHoanTien, trangThai: TrangThaiHoanTien.CHO_HOAN },
        data: { lyDoLoi: reason },
      });
      await this.audit.record({
        maNguoiDung: actorId,
        hanhDong: 'RECONCILE_DOI_SOAT_REFUND_UNKNOWN',
        doiTuong: 'HoanTien',
        maDoiTuong: claim.maHoanTien,
        duLieuMoi: {
          maDatVe,
          maThanhToan: claim.maThanhToan,
          idempotencyKey: claim.idempotencyKey,
          soTien: claim.soTien,
          reason,
        },
      });
      if (err instanceof ServiceUnavailableException) {
        throw err;
      }
      throw new ServiceUnavailableException(
        'Cổng thanh toán không phản hồi kịp thời; giao dịch hoàn tiền được giữ ở trạng thái CHO_HOAN để đối soát an toàn',
      );
    }

    // Phase 3: Conditional state finalization
    await this.prisma.hoanTien.updateMany({
      where: { maHoanTien: claim.maHoanTien, trangThai: TrangThaiHoanTien.CHO_HOAN },
      data: {
        maGiaoDichHoan: gw.status === 'LOI' ? null : gw.maGiaoDichHoan,
        trangThai: gw.status as TrangThaiHoanTien,
        lyDoLoi: gw.status === 'LOI' ? 'Lỗi hoàn tiền DOI_SOAT từ cổng thanh toán' : null,
      },
    });
    const updated = await this.prisma.hoanTien.findUniqueOrThrow({
      where: { maHoanTien: claim.maHoanTien },
    });

    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'RECONCILE_DOI_SOAT_REFUND',
      doiTuong: 'HoanTien',
      maDoiTuong: updated.maHoanTien,
      duLieuMoi: {
        maDatVe,
        maThanhToan: claim.maThanhToan,
        idempotencyKey: claim.idempotencyKey,
        loaiHoan: updated.loaiHoan,
        soTien: claim.soTien,
        trangThai: updated.trangThai,
        lyDo,
      },
    });

    return updated;
  }
}
