import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  LoaiHoanTien,
  TrangThaiDatVe,
  TrangThaiHoanTien,
  TrangThaiThanhToan,
} from '@prisma/client';
import { PrismaService } from '../../config/db';
import { AuditService } from '../rbac/audit.service';
import { MockSandboxPaymentAdapter } from './mock-sandbox.adapter';

@Injectable()
export class ReconciliationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adapter: MockSandboxPaymentAdapter,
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

  async refundDoiSoat(maDatVe: string, lyDo: string, actorId: string) {
    const datVe = await this.prisma.datVe.findUnique({
      where: { maDatVe },
      include: {
        thanhToans: {
          where: { trangThai: TrangThaiThanhToan.DOI_SOAT },
          orderBy: { thoiGianThanhToan: 'desc' },
        },
        hoanTiens: { where: { loaiHoan: LoaiHoanTien.DOI_SOAT_DEN_MUON } },
      },
    });
    if (!datVe) throw new NotFoundException('Không tìm thấy đơn đặt vé đối soát');

    const doiSoatPayment = datVe.thanhToans.find(
      (p) =>
        !datVe.hoanTiens.some(
          (h) => h.maThanhToan === p.maThanhToan && h.trangThai === TrangThaiHoanTien.THANH_CONG,
        ),
    );
    if (!doiSoatPayment) {
      if (datVe.thanhToans.length > 0) {
        throw new ConflictException('Giao dịch DOI_SOAT này đã được hoàn tiền thành công');
      }
      throw new ConflictException('Không tìm thấy giao dịch thanh toán DOI_SOAT tương ứng');
    }

    const soTien = Number(doiSoatPayment.soTien);
    const created = await this.prisma.hoanTien.create({
      data: {
        maDatVe: datVe.maDatVe,
        maYeuCau: null,
        maThanhToan: doiSoatPayment.maThanhToan,
        loaiHoan: LoaiHoanTien.DOI_SOAT_DEN_MUON,
        soTien,
        trangThai: TrangThaiHoanTien.CHO_HOAN,
      },
    });

    const gw = await this.adapter.requestRefund({
      maGiaoDich: doiSoatPayment.maGiaoDich,
      soTien,
      lyDo,
    });

    const updated = await this.prisma.hoanTien.update({
      where: { maHoanTien: created.maHoanTien },
      data: {
        maGiaoDichHoan: gw.status === 'LOI' ? null : gw.maGiaoDichHoan,
        trangThai: gw.status as TrangThaiHoanTien,
        lyDoLoi: gw.status === 'LOI' ? 'Lỗi hoàn tiền DOI_SOAT từ cổng thanh toán' : null,
      },
    });

    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'RECONCILE_DOI_SOAT_REFUND',
      doiTuong: 'HoanTien',
      maDoiTuong: updated.maHoanTien,
      duLieuMoi: {
        maDatVe,
        maThanhToan: doiSoatPayment.maThanhToan,
        loaiHoan: updated.loaiHoan,
        soTien,
        trangThai: updated.trangThai,
        lyDo,
      },
    });

    return updated;
  }
}
