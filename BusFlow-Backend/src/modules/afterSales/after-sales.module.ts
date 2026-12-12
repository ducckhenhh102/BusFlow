import { Module } from '@nestjs/common';
import { BookingModule } from '../booking/booking.module';
import { PaymentsModule } from '../payments/payments.module';
import { AfterSalesController } from './after-sales.controller';
import { AfterSalesService } from './after-sales.service';

@Module({
  imports: [BookingModule, PaymentsModule],
  controllers: [AfterSalesController],
  providers: [AfterSalesService],
  exports: [AfterSalesService],
})
export class AfterSalesModule {}
