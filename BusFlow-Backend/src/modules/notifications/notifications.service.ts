import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/db';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyNotifications(userId: string) {
    return this.prisma.thongBao.findMany({
      where: { maNguoiDung: userId },
      orderBy: { maThongBao: 'desc' },
      take: 50,
    });
  }

  async getMyLoyalty(userId: string) {
    const kh = await this.prisma.khachHang.findUnique({
      where: { maNguoiDung: userId },
      include: {
        lichSuDiem: {
          orderBy: { maLichSu: 'desc' },
          take: 50,
        },
      },
    });
    if (!kh) throw new NotFoundException('Không tìm thấy hồ sơ khách hàng');
    return {
      tongDiem: kh.tongDiem,
      hangThanhVien: kh.hangThanhVien,
      lichSu: kh.lichSuDiem,
    };
  }
}
