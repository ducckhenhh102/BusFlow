import { Module } from '@nestjs/common';
import { BookingModule } from '../booking/booking.module';
import { TicketsModule } from '../tickets/tickets.module';
import { MockSandboxPaymentAdapter } from './mock-sandbox.adapter';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [BookingModule, TicketsModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, MockSandboxPaymentAdapter],
  exports: [PaymentsService, MockSandboxPaymentAdapter],
})
export class PaymentsModule {}
