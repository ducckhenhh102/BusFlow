import { Module } from '@nestjs/common';
import { BookingModule } from '../booking/booking.module';
import { TicketsModule } from '../tickets/tickets.module';
import { MockSandboxPaymentAdapter } from './mock-sandbox.adapter';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { ReconciliationService } from './reconciliation.service';

@Module({
  imports: [BookingModule, TicketsModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, MockSandboxPaymentAdapter, ReconciliationService],
  exports: [PaymentsService, MockSandboxPaymentAdapter, ReconciliationService],
})
export class PaymentsModule {}
