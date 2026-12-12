import { Injectable } from '@nestjs/common';
import { ChucVu, KenhThongBao, LoaiChinhSach, TrangThaiChuyenXe, TrangThaiKhaiThac, TrangThaiThongBao } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaReadService, PrismaService } from '../../config/db';
import { ChatbotResponse, RuleGroundedChatbotAdapter } from './ai-assistant.adapter';

function normalizeVn(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

@Injectable()
export class ChatbotService {
  private readonly adapter = new RuleGroundedChatbotAdapter();

  constructor(
    private readonly prisma: PrismaService,
    private readonly prismaRead: PrismaReadService,
  ) {}

  async handleMessage(message: string, userId?: string): Promise<ChatbotResponse> {
    const intent = this.adapter.classifyIntent(message);

    if (intent === 'ESCALATE_CSKH') {
      const cskhStaff = await this.prisma.nhanVien.findFirst({
        where: { chucVu: ChucVu.CSKH, maNguoiDung: { not: null } },
      });
      await this.prisma.thongBao.create({
        data: {
          maNguoiDung: cskhStaff?.maNguoiDung ?? userId ?? null,
          nguoiNhanLienHe: cskhStaff?.soDienThoai ?? 'CSKH-QUEUE',
          kenh: KenhThongBao.EMAIL,
          tieuDe: 'Yêu cầu hỗ trợ CSKH từ Chatbot 24/7',
          noiDung: `Khách hàng (${userId ?? 'Khách vãng lai'}) gửi yêu cầu: "${message}"`,
          trangThai: TrangThaiThongBao.DA_GUI,
          thoiGianGui: new Date(),
          maSuKien: `cskh-chat:${randomUUID()}`,
        },
      });

      return {
        reply:
          'Chatbot không trực tiếp thực hiện hủy vé hay hoàn tiền. Yêu cầu của bạn đã được chuyển tới bộ phận CSKH (Hotline 1900-6067) và bạn có thể tự quản lý vé tại mục Vé của tôi.',
        intent: 'ESCALATE_CSKH',
        links: [
          { label: 'Vé của tôi', href: '/my-tickets' },
          { label: 'Hủy / Đổi vé', href: '/cancel-reschedule' },
        ],
        escalated: true,
      };
    }

    if (intent === 'POLICY') {
      const policy = await this.prismaRead.chinhSachHeThong.findFirst({
        where: { loaiChinhSach: LoaiChinhSach.HUY_DOI_VE, trangThai: 'HIEU_LUC' },
        orderBy: { hieuLucTu: 'desc' },
      });
      const cfg = (policy?.cauHinhJson ?? {}) as { tiers?: Array<{ minHours?: number; feePercent?: number }> };
      const summary =
        cfg.tiers && cfg.tiers.length > 0
          ? cfg.tiers.map((t) => `trước >= ${t.minHours}h: phí ${t.feePercent}%`).join(', ')
          : 'trước >= 24h: phí 10%, từ 4h–24h: phí 30%';
      return {
        reply: `Chính sách hủy/đổi vé hiện hành (${policy?.maHieu ?? 'Mặc định'}): ${summary}. Tích điểm: 1 điểm / 100.000đ, quy đổi 1 điểm = 1.000đ.`,
        intent: 'POLICY',
        links: [{ label: 'Vé của tôi', href: '/my-tickets' }],
        escalated: false,
      };
    }

    if (intent === 'SCHEDULE' || intent === 'PRICE') {
      const qNorm = normalizeVn(message);
      const routes = await this.prismaRead.tuyenDuong.findMany({
        where: { trangThai: TrangThaiKhaiThac.HOAT_DONG },
        include: {
          tuyenTrams: { include: { tram: true } },
          chuyenXes: {
            where: { trangThai: TrangThaiChuyenXe.MO_BAN, gioKhoiHanh: { gt: new Date() } },
            orderBy: { gioKhoiHanh: 'asc' },
            take: 3,
          },
        },
      });

      const matched = routes.filter((r) => {
        const tokens = [
          r.maTuyenCode,
          r.benDi,
          r.benDen,
          ...r.tuyenTrams.map((t) => t.tram.tenTram),
          ...r.tuyenTrams.map((t) => t.tram.tinhThanh),
        ]
          .map(normalizeVn)
          .filter((x) => x.length >= 2);
        const hits = new Set(tokens.filter((tok) => qNorm.includes(tok)));
        return hits.size >= 2 || qNorm.includes(normalizeVn(r.maTuyenCode));
      });

      if (matched.length === 0) {
        return {
          reply:
            'Hiện tại BusFlow chưa khai thác tuyến đường theo yêu cầu của bạn. Vui lòng kiểm tra danh sách tuyến đang mở bán trên trang tìm chuyến.',
          intent: 'UNKNOWN',
          links: [{ label: 'Tìm chuyến xe', href: '/' }],
          escalated: false,
        };
      }

      const lines = matched.map((r) => {
        const minP = Number(r.giaToiThieu).toLocaleString('vi-VN');
        const maxP = Number(r.giaToiDa).toLocaleString('vi-VN');
        const nextTrips =
          r.chuyenXes.length > 0
            ? r.chuyenXes
                .map((c) => `${c.gioKhoiHanh.toISOString().slice(0, 16).replace('T', ' ')} (${Number(c.giaVeCoBan).toLocaleString('vi-VN')}đ)`)
                .join(', ')
            : 'đang cập nhật lịch chạy mới';
        return `Tuyến ${r.maTuyenCode} (${r.benDi} → ${r.benDen}): khung giá ${minP}đ – ${maxP}đ. Chuyến sắp chạy: ${nextTrips}.`;
      });

      return {
        reply: lines.join('\n'),
        intent: 'SCHEDULE',
        links: [{ label: 'Tìm chuyến & đặt vé', href: '/' }],
        escalated: false,
      };
    }

    return {
      reply:
        'Xin chào! Tôi là trợ lý ảo BusFlow 24/7. Bạn có thể hỏi về lịch chạy, giá vé các tuyến đang khai thác, chính sách hủy/đổi vé hoặc yêu cầu kết nối CSKH.',
      intent: 'UNKNOWN',
      links: [{ label: 'Tìm chuyến xe', href: '/' }],
      escalated: false,
    };
  }
}
