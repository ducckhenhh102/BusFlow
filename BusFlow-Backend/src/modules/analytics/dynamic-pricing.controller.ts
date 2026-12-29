import { Body, Controller, Get, HttpCode, Param, Post, Res, UseGuards } from '@nestjs/common';
import { ChucVu, VaiTro } from '@prisma/client';
import { Response } from 'express';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { Roles, RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import { RejectProposalDto } from './analytics.dto';
import { DynamicPricingService } from './dynamic-pricing.service';

@UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
@Controller('api/v1/pricing')
export class DynamicPricingController {
  constructor(private readonly pricing: DynamicPricingService) {}

  @Post('trips/:maChuyen/suggest')
  @Roles(VaiTro.ADMIN, VaiTro.DIEU_HANH)
  @Positions(ChucVu.DIEU_HANH, ChucVu.LANH_DAO, ChucVu.ADMIN)
  async suggest(@Param('maChuyen') maChuyen: string, @CurrentUser() user: JwtPayload, @Res() res: Response) {
    const result = await this.pricing.suggestForTrip(maChuyen, user.sub);
    return res.status(result.created ? 201 : 200).json(result.body);
  }

  @Get('proposals')
  @Roles(VaiTro.ADMIN, VaiTro.DIEU_HANH)
  @Positions(ChucVu.LANH_DAO, ChucVu.DIEU_HANH, ChucVu.ADMIN)
  listProposals() {
    return this.pricing.listProposals();
  }

  @Post('proposals/:maDeXuat/approve')
  @HttpCode(200)
  @Roles(VaiTro.ADMIN)
  @Positions(ChucVu.LANH_DAO, ChucVu.ADMIN)
  approve(@Param('maDeXuat') maDeXuat: string, @CurrentUser() user: JwtPayload) {
    return this.pricing.approveProposal(maDeXuat, user.sub);
  }

  @Post('proposals/:maDeXuat/reject')
  @HttpCode(200)
  @Roles(VaiTro.ADMIN)
  @Positions(ChucVu.LANH_DAO, ChucVu.ADMIN)
  reject(
    @Param('maDeXuat') maDeXuat: string,
    @Body() dto: RejectProposalDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.pricing.rejectProposal(maDeXuat, dto.lyDoTuChoi, user.sub);
  }
}
