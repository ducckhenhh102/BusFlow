import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { HangThanhVien, LoaiBienDongDiem, Prisma } from '@prisma/client';
import { PrismaService } from '../config/db';
import { RabbitMqService } from '../config/rabbitmq';
import { BookingConfirmedEvent } from './notifications.worker';

function resolveTier(points: number): HangThanhVien {
  if (points >= 1500) return HangThanhVien.KIM_CUONG;
  if (points >= 500) return HangThanhVien.VANG;
  if (points >= 100) return HangThanhVien.BAC;
  return HangThanhVien.DONG;
}

@Injectable()
export class LoyaltyWorker implements OnModuleInit {
  private readonly logger = new Logger(LoyaltyWorker.name);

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
      await ch.assertQueue('q.loyalty', {
        durable: true,
        arguments: { 'x-dead-letter-exchange': 'busflow.dlx' },
      });
      await ch.bindQueue('q.loyalty', 'busflow.events', 'booking.confirmed');
      await ch.consume('q.loyalty', async (msg) => {
        if (!msg) return;
        try {
          const payload = JSON.parse(msg.content.toString()) as BookingConfirmedEvent;
          await this.handleBookingConfirmed(payload);
          ch.ack(msg);
        } catch (err) {
          this.logger.warn(`Failed processing loyalty event: ${(err as Error).message}`);
          ch.nack(msg, false, false);
        }
      });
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
        return; // Idempotent duplicate event
      }
      throw err;
    }
  }
}
