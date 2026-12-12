import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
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

export interface TripScheduleChangedEvent {
  eventId: string;
  maChuyen: string;
  maDatVe?: string;
  maNguoiDung?: string | null;
  lienHe?: string;
  tieuDe: string;
  noiDung: string;
}

export interface RefundUpdatedEvent {
  eventId: string;
  maHoanTien: string;
  maDatVe: string;
  maNguoiDung?: string | null;
  lienHe?: string;
  soTien: number;
  trangThai: string;
}

@Injectable()
export class NotificationsWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsWorker.name);
  private consumerTag: string | null = null;
  private isShuttingDown = false;

  constructor(
    private readonly rabbitMq: RabbitMqService,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleDestroy() {
    this.isShuttingDown = true;
    if (this.consumerTag) {
      try {
        const ch = await this.rabbitMq.getChannel();
        if (ch) await ch.cancel(this.consumerTag);
      } catch {
        // Channel may already be closing
      }
      this.consumerTag = null;
    }
  }

  async onModuleInit() {
    try {
      const ch = await this.rabbitMq.getChannel();
      if (!ch) return;
      await ch.assertExchange('busflow.dlx', 'topic', { durable: true });
      await ch.assertExchange('busflow.events', 'topic', { durable: true });
      const prefix = process.env.RABBITMQ_QUEUE_PREFIX || '';
      const queueName = `${prefix}q.notifications`;
      await ch.assertQueue(queueName, {
        durable: !prefix,
        autoDelete: Boolean(prefix),
        arguments: { 'x-dead-letter-exchange': 'busflow.dlx' },
      });
      await ch.bindQueue(queueName, 'busflow.events', 'booking.confirmed');
      await ch.bindQueue(queueName, 'busflow.events', 'trip.schedule_changed');
      await ch.bindQueue(queueName, 'busflow.events', 'refund.updated');
      const consumed = await ch.consume(queueName, async (msg) => {
        if (!msg || this.isShuttingDown) return;
        try {
          const routingKey = msg.fields.routingKey;
          const payload = JSON.parse(msg.content.toString());
          if (routingKey === 'trip.schedule_changed') {
            await this.handleScheduleChanged(payload as TripScheduleChangedEvent);
          } else if (routingKey === 'refund.updated') {
            await this.handleRefundUpdated(payload as RefundUpdatedEvent);
          } else {
            await this.handleBookingConfirmed(payload as BookingConfirmedEvent);
          }
          try {
            ch.ack(msg);
          } catch {
            // Channel may be closing during graceful shutdown
          }
        } catch (err) {
          if (!this.isShuttingDown) {
            this.logger.warn(`Failed processing notification event: ${(err as Error).message}`);
          }
          try {
            ch.nack(msg, false, false);
          } catch {
            // Channel may be closing during graceful shutdown
          }
        }
      });
      this.consumerTag = consumed.consumerTag;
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
          maChuyen: evt.maChuyen ?? null,
          maDatVe: evt.maDatVe,
          kenh: KenhThongBao.EMAIL,
          tieuDe: 'Xác nhận đặt vé BusFlow',
          noiDung: `Đơn đặt vé ${evt.maDatVe} đã được xác nhận thành công.`,
          trangThai: TrangThaiThongBao.DA_GUI,
          thoiGianGui: new Date(),
          maSuKien,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return;
      }
      throw err;
    }
  }

  async handleScheduleChanged(evt: TripScheduleChangedEvent) {
    const maSuKien = `disruption:${evt.eventId}`;
    try {
      await this.prisma.thongBao.create({
        data: {
          maNguoiDung: evt.maNguoiDung ?? null,
          nguoiNhanLienHe: evt.lienHe ?? null,
          maChuyen: evt.maChuyen,
          maDatVe: evt.maDatVe ?? null,
          kenh: KenhThongBao.SMS,
          tieuDe: evt.tieuDe,
          noiDung: evt.noiDung,
          trangThai: TrangThaiThongBao.DA_GUI,
          thoiGianGui: new Date(),
          maSuKien,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return;
      }
      throw err;
    }
  }

  async handleRefundUpdated(evt: RefundUpdatedEvent) {
    const maSuKien = `refund:${evt.eventId}`;
    try {
      await this.prisma.thongBao.create({
        data: {
          maNguoiDung: evt.maNguoiDung ?? null,
          nguoiNhanLienHe: evt.lienHe ?? null,
          maDatVe: evt.maDatVe,
          kenh: KenhThongBao.EMAIL,
          tieuDe: 'Cập nhật trạng thái hoàn tiền BusFlow',
          noiDung: `Yêu cầu hoàn tiền ${evt.soTien.toLocaleString('vi-VN')} đ hiện có trạng thái: ${evt.trangThai}.`,
          trangThai: TrangThaiThongBao.DA_GUI,
          thoiGianGui: new Date(),
          maSuKien,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return;
      }
      throw err;
    }
  }
}
