import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { KenhThongBao, Prisma, TrangThaiThongBao } from '@prisma/client';
import { PrismaService } from '../config/db';
import { RabbitMqService } from '../config/rabbitmq';

export interface BookingConfirmedEvent {
  eventId: string;
  maDatVe: string;
  maKhachHang: string;
  maNguoiDung?: string | null;
  lienHe?: string;
  maChuyen?: string;
  tongTienThucTra?: number;
  tongTien?: number;
}

@Injectable()
export class NotificationsWorker implements OnModuleInit {
  private readonly logger = new Logger(NotificationsWorker.name);

  constructor(
    private readonly rabbitMq: RabbitMqService,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit() {
    try {
      const ch = await this.rabbitMq.getChannel();
      if (!ch) return;
      await ch.assertExchange('busflow.dlx', 'topic', { durable: true });
      await ch.assertExchange('busflow.events', 'topic', { durable: true });
      await ch.assertQueue('q.notifications', {
        durable: true,
        arguments: { 'x-dead-letter-exchange': 'busflow.dlx' },
      });
      await ch.bindQueue('q.notifications', 'busflow.events', 'booking.confirmed');
      await ch.consume('q.notifications', async (msg) => {
        if (!msg) return;
        try {
          const payload = JSON.parse(msg.content.toString()) as BookingConfirmedEvent;
          await this.handleBookingConfirmed(payload);
          ch.ack(msg);
        } catch (err) {
          this.logger.warn(`Failed processing notification event: ${(err as Error).message}`);
          ch.nack(msg, false, false);
        }
      });
    } catch (err) {
      this.logger.warn(`NotificationsWorker init skipped: ${(err as Error).message}`);
    }
  }

  async handleBookingConfirmed(evt: BookingConfirmedEvent) {
    const maSuKien = `notify:${evt.eventId}`;
    try {
      await this.prisma.thongBao.create({
        data: {
          maNguoiDung: evt.maNguoiDung ?? null,
          nguoiNhanLienHe: evt.lienHe ?? null,
          maDatVe: evt.maDatVe,
          kenh: KenhThongBao.EMAIL,
          tieuDe: 'Xác nhận đặt vé BusFlow',
          noiDung: `Đơn đặt vé ${evt.maDatVe} đã được xác nhận thành công.`,
          trangThai: TrangThaiThongBao.DA_GUI,
          maSuKien,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return; // Idempotent duplicate event
      }
      throw err;
    }
  }
}
