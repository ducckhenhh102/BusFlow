import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { ChucVu, VaiTro } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { Roles, RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import { AnalyticsQueryDto } from './analytics.dto';
import { AnalyticsService } from './analytics.service';

@UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
@Roles(VaiTro.ADMIN)
@Positions(ChucVu.KE_TOAN, ChucVu.LANH_DAO, ChucVu.ADMIN)
@Controller('api/v1/analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('revenue')
  getRevenue(@Query() query: AnalyticsQueryDto) {
    return this.analytics.getRevenueReport(query);
  }

  @Get('operations')
  getOperations(@Query() query: AnalyticsQueryDto) {
    return this.analytics.getOperationsKpi(query);
  }

  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  exportCsv(@Query() query: AnalyticsQueryDto, @CurrentUser() user: JwtPayload) {
    return this.analytics.exportCsv(query, user.sub);
  }
}
