import { Module } from '@nestjs/common';
import { HoldExpiryCron } from '../../queues/hold-expiry.cron';
import { SeatEventsGateway } from '../../realtime/seat-events.gateway';
import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';
import { SeatLockService } from './seat-lock.service';

@Module({
  controllers: [BookingController],
  providers: [BookingService, SeatLockService, SeatEventsGateway, HoldExpiryCron],
  exports: [BookingService, SeatLockService, SeatEventsGateway],
})
export class BookingModule {}
