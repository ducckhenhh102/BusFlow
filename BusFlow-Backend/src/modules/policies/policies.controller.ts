import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ChucVu, LoaiChinhSach, VaiTro } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { Roles, RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import { CreatePolicyDto } from './policies.dto';
import { PoliciesService } from './policies.service';

@Controller('api/v1')
export class PoliciesController {
  constructor(private readonly policies: PoliciesService) {}

  @Get('policies')
  @UseGuards(JwtAuthGuard)
  listPolicies(@Query('loaiChinhSach') loaiChinhSach?: LoaiChinhSach) {
    return this.policies.listPolicies(loaiChinhSach);
  }

  @Post('policies')
  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Roles(VaiTro.ADMIN)
  @Positions(ChucVu.ADMIN)
  createPolicy(@Body() dto: CreatePolicyDto, @CurrentUser() user: JwtPayload) {
    return this.policies.createPolicy(dto, user.sub);
  }

  @Get('audit-logs')
  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Roles(VaiTro.ADMIN)
  @Positions(ChucVu.ADMIN, ChucVu.LANH_DAO)
  queryAuditLogs(
    @Query('doiTuong') doiTuong?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.policies.queryAuditLogs({ doiTuong, from, to });
  }
}
