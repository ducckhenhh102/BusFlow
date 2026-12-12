import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AppConfigModule } from './config/config.module';
import { HealthController } from './health.controller';
import { PrismaErrorFilter } from './middleware/error.filter';
import { AuthModule } from './modules/auth/auth.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { RoutesModule } from './modules/routes/routes.module';
import { FleetModule } from './modules/fleet/fleet.module';
import { SchedulesModule } from './modules/schedules/schedules.module';

@Module({
  imports: [AppConfigModule, RbacModule, AuthModule, RoutesModule, FleetModule, SchedulesModule],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: PrismaErrorFilter }],
})
export class AppModule {}
