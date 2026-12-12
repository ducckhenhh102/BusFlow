import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { HangThanhVien, LoaiBienDongDiem, Prisma } from '@prisma/client';
import { PrismaService } from '../config/db';
import { RabbitMqService } from '../config/rabbitmq';
import { BookingConfirmedEvent } from './notifications.worker';

export interface TicketCancelledEvent {
  eventId: string;
  maVe: string;
  maDatVe: string;
  maKhachHang: string;
  ticketFare: number;
}

function resolveTier(points: number): HangThanhVien {
  if (points >= 1500) return HangThanhVien.KIM_CUONG;
  if (points >= 500) return HangThanhVien.VANG;
  if (points >= 100) return HangThanhVien.BAC;
  return HangThanhVien.DONG;
}

@Injectable()
export class LoyaltyWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LoyaltyWorker.name);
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
      const queueName = `${prefix}q.loyalty`;
      await ch.assertQueue(queueName, {
        durable: !prefix,
        autoDelete: Boolean(prefix),
        arguments: { 'x-dead-letter-exchange': 'busflow.dlx' },
      });
      await ch.bindQueue(queueName, 'busflow.events', 'booking.confirmed');
      await ch.bindQueue(queueName, 'busflow.events', 'ticket.cancelled');
      const consumed = await ch.consume(queueName, async (msg) => {
        if (!msg || this.isShuttingDown) return;
        try {
          const routingKey = msg.fields.routingKey;
          const payload = JSON.parse(msg.content.toString());
          if (routingKey === 'ticket.cancelled') {
            await this.handleTicketCancelled(payload as TicketCancelledEvent);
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
            this.logger.warn(`Failed processing loyalty event: ${(err as Error).message}`);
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
      this.logger.warn(`LoyaltyWorker init skipped: ${(err as Error).message}`);
    }
  }

  async handleBookingConfirmed(evt: BookingConfirmedEvent) {
    const amount = Number(evt.tongTienThucTra ?? evt.tongTien ?? 0);
    const earned = Math.floor(amount / 100000);
    const maSuKien = `loyalty:${evt.eventId}`;

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.lichSuDiemThuong.create({
          data: {
            maKhachHang: evt.maKhachHang,
            maDatVe: evt.maDatVe,
            loaiBienDong: LoaiBienDongDiem.CONG_MUA_VE,
            soDiem: earned,
            maSuKien,
          },
        });
        if (earned > 0) {
          const updated = await tx.khachHang.update({
            where: { maKhachHang: evt.maKhachHang },
            data: { tongDiem: { increment: earned } },
          });
          const newTier = resolveTier(updated.tongDiem);
          if (newTier !== updated.hangThanhVien) {
            await tx.khachHang.update({
              where: { maKhachHang: evt.maKhachHang },
              data: { hangThanhVien: newTier },
            });
          }
        }
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return;
      }
      throw err;
    }
  }

  async handleTicketCancelled(evt: TicketCancelledEvent) {
    const clawback = Math.floor(Number(evt.ticketFare || 0) / 100000);
    const maSuKien = `clawback:${evt.eventId}`;

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT ma_khach_hang FROM khach_hang WHERE ma_khach_hang = ${evt.maKhachHang}::uuid FOR UPDATE`;
        const kh = await tx.khachHang.findUniqueOrThrow({ where: { maKhachHang: evt.maKhachHang } });

        await tx.lichSuDiemThuong.create({
          data: {
            maKhachHang: evt.maKhachHang,
            maDatVe: evt.maDatVe,
            loaiBienDong: LoaiBienDongDiem.DIEU_CHINH_HUY,
            soDiem: -clawback,
            maSuKien,
          },
        });

        const nextPoints = Math.max(0, kh.tongDiem - clawback);
        await tx.khachHang.update({
          where: { maKhachHang: evt.maKhachHang },
          data: {
            tongDiem: nextPoints,
            hangThanhVien: resolveTier(nextPoints),
          },
        });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return;
      }
      throw err;
    }
  }
}
