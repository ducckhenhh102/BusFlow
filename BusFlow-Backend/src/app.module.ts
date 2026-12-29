import { OperationsController } from './modules/operations.controller';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { AppConfigModule } from './config/config.module';
import { HealthController } from './health.controller';
import { PrismaErrorFilter } from './middleware/error.filter';
import { HttpLoggerMiddleware } from './observability/httpLogger';
import { MetricsController } from './observability/metrics';
import { AuthModule } from './modules/auth/auth.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { RoutesModule } from './modules/routes/routes.module';
import { FleetModule } from './modules/fleet/fleet.module';
import { SchedulesModule } from './modules/schedules/schedules.module';
import { BookingModule } from './modules/booking/booking.module';
import { TicketsModule } from './modules/tickets/tickets.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { BoardingModule } from './modules/boarding/boarding.module';
import { AfterSalesModule } from './modules/afterSales/after-sales.module';
import { CargoModule } from './modules/cargo/cargo.module';
import { UsersModule } from './modules/users/users.module';
import { PoliciesModule } from './modules/policies/policies.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { ChatbotModule } from './modules/chatbot/chatbot.module';
import { BackupModule } from './modules/backup/backup.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    AppConfigModule,
    RbacModule,
    AuthModule,
    RoutesModule,
    FleetModule,
    SchedulesModule,
    BookingModule,
    TicketsModule,
    PaymentsModule,
    NotificationsModule,
    BoardingModule,
    AfterSalesModule,
    CargoModule,
    UsersModule,
    PoliciesModule,
    AnalyticsModule,
    ChatbotModule,
    BackupModule,
  ],
  controllers: [OperationsController, HealthController, MetricsController],
  providers: [{ provide: APP_FILTER, useClass: PrismaErrorFilter }],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(HttpLoggerMiddleware).forRoutes('*');
  }
}
