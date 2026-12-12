import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { DynamicPricingController } from './dynamic-pricing.controller';
import { DynamicPricingService } from './dynamic-pricing.service';

@Module({
  controllers: [AnalyticsController, DynamicPricingController],
  providers: [AnalyticsService, DynamicPricingService],
  exports: [AnalyticsService, DynamicPricingService],
})
export class AnalyticsModule {}
