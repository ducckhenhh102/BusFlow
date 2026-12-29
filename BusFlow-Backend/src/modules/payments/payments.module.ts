import { Module } from '@nestjs/common';
import { loadEnv } from '../../config/env';
import { BookingModule } from '../booking/booking.module';
import { TicketsModule } from '../tickets/tickets.module';
import { MockSandboxPaymentAdapter } from './mock-sandbox.adapter';
import {
  PAYMENT_GATEWAY_ADAPTER,
  PaymentGatewayAdapter,
  UnconfiguredLivePaymentAdapter,
} from './payment-gateway.adapter';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { ReconciliationService } from './reconciliation.service';

@Module({
  imports: [BookingModule, TicketsModule],
  controllers: [PaymentsController],
  providers: [
    MockSandboxPaymentAdapter,
    {
      provide: PAYMENT_GATEWAY_ADAPTER,
      inject: [MockSandboxPaymentAdapter],
      useFactory: (sandbox: MockSandboxPaymentAdapter): PaymentGatewayAdapter => {
        const env = loadEnv();
        if (env.NODE_ENV === 'production' && env.PAYMENT_MODE === 'live') {
          return new UnconfiguredLivePaymentAdapter(env.PAYMENT_PROVIDER);
        }
        return sandbox;
      },
    },
    PaymentsService,
    ReconciliationService,
  ],
  exports: [PaymentsService, MockSandboxPaymentAdapter, PAYMENT_GATEWAY_ADAPTER, ReconciliationService],
})
export class PaymentsModule {}
