import { Module } from '@nestjs/common';
import { LoyaltyWorker } from '../../queues/loyalty.worker';
import { NotificationsWorker } from '../../queues/notifications.worker';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsWorker, LoyaltyWorker],
  exports: [NotificationsService],
})
export class NotificationsModule {}
