import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { VaiTro } from '@prisma/client';
import { PrismaService } from '../../config/db';
import { TicketPdfService } from './ticket-pdf.service';

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pdfService: TicketPdfService,
  ) {}

  async getMyTickets(userId: string) {
    return this.prisma.veXe.findMany({
      where: {
        chiTiet: {
          datVe: {
            khachHang: { maNguoiDung: userId },
          },
        },
      },
      include: {
        danhGia: true,
        chiTiet: {
          include: {
            ghe: true,
            tramLen: true,
            tramXuong: true,
            datVe: {
              include: {
                chuyen: { include: { tuyen: true, xe: true } },
              },
            },
          },
        },
      },
      orderBy: { ngayPhatHanh: 'desc' },
    });
  }

  async getTicketById(maVe: string, userId: string, role: VaiTro) {
    const ve = await this.prisma.veXe.findUnique({
      where: { maVe },
      include: {
        danhGia: true,
        chiTiet: {
          include: {
            ghe: true,
            tramLen: true,
            tramXuong: true,
            datVe: {
              include: {
                khachHang: true,
                chuyen: { include: { tuyen: true, xe: true } },
              },
            },
          },
        },
      },
    });
    if (!ve) throw new NotFoundException('Không tìm thấy vé xe');
    if (
      role === VaiTro.HANH_KHACH &&
      ve.chiTiet.datVe.khachHang.maNguoiDung !== userId
    ) {
      throw new ForbiddenException('Không có quyền xem vé này');
    }
    return ve;
  }

  async getTicketQr(maVe: string, userId: string, role: VaiTro) {
    const ve = await this.getTicketById(maVe, userId, role);
    const qrDataUrl = await this.pdfService.generateQrDataUrl(ve.maQr);
    return { maVe: ve.maVe, maQr: ve.maQr, qrDataUrl };
  }

  async getTicketPdfUrl(maVe: string, userId: string, role: VaiTro) {
    const ve = await this.getTicketById(maVe, userId, role);
    const url = await this.pdfService.getPresignedPdfUrl(ve.maVe);
    return { maVe: ve.maVe, url };
  }

  async getTicketPdfBuffer(maVe: string, userId: string, role: VaiTro): Promise<Buffer> {
    const ve = await this.getTicketById(maVe, userId, role);
    const existing = await this.pdfService.getPdfBuffer(ve.maVe);
    if (existing) {
      return existing;
    }
    const tuyen = ve.chiTiet.datVe.chuyen.tuyen;
    const params = {
      maVe: ve.maVe,
      maQr: ve.maQr,
      routeLabel: tuyen ? `${tuyen.maTuyenCode} (${tuyen.benDi} - ${tuyen.benDen})` : 'BusFlow',
      seatNumber: ve.chiTiet.ghe?.soGhe || 'N/A',
      departureIso: ve.chiTiet.datVe.chuyen.gioKhoiHanh.toISOString(),
      amountVnd: Number(ve.chiTiet.giaVe || 0),
    };
    await this.pdfService.generateAndUpload(params).catch(() => undefined);
    return this.pdfService.buildPdfBuffer(params);
  }
}
