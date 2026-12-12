import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ChucVu, TrangThaiYeuCauDoiHuy, VaiTro } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { Roles, RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import {
  CancelTicketDto,
  CreateReviewDto,
  DecisionAfterSalesDto,
  RescheduleTicketDto,
} from './after-sales.dto';
import { AfterSalesService } from './after-sales.service';

@Controller('api/v1')
export class AfterSalesController {
  constructor(private readonly afterSales: AfterSalesService) {}

  @Get('after-sales/requests')
  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Roles(VaiTro.ADMIN, VaiTro.BAN_VE, VaiTro.DIEU_HANH)
  @Positions(ChucVu.CSKH, ChucVu.BAN_VE, ChucVu.KE_TOAN)
  listRequests(@Query('status') status?: TrangThaiYeuCauDoiHuy) {
    return this.afterSales.listRequests(status);
  }

  @Post('after-sales/cancel')
  @UseGuards(JwtAuthGuard)
  cancelTicket(@Body() dto: CancelTicketDto, @CurrentUser() user: JwtPayload) {
    return this.afterSales.cancelTicket(dto, user);
  }

  @Post('after-sales/reschedule')
  @UseGuards(JwtAuthGuard)
  rescheduleTicket(@Body() dto: RescheduleTicketDto, @CurrentUser() user: JwtPayload) {
    return this.afterSales.rescheduleTicket(dto, user);
  }

  @Post('after-sales/requests/:maYeuCau/decision')
  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Roles(VaiTro.ADMIN, VaiTro.BAN_VE)
  @Positions(ChucVu.CSKH)
  decideRequest(
    @Param('maYeuCau') maYeuCau: string,
    @Body() dto: DecisionAfterSalesDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.afterSales.decideRequest(maYeuCau, dto, user.sub);
  }

  @Post('after-sales/refunds/:maHoanTien/retry')
  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Roles(VaiTro.ADMIN)
  @Positions(ChucVu.KE_TOAN)
  retryRefund(@Param('maHoanTien') maHoanTien: string, @CurrentUser() user: JwtPayload) {
    return this.afterSales.retryRefund(maHoanTien, user.sub);
  }

  @Post('reviews')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(VaiTro.HANH_KHACH)
  createReview(@Body() dto: CreateReviewDto, @CurrentUser() user: JwtPayload) {
    return this.afterSales.createReview(dto, user.sub);
  }

  @Get('reviews/trip/:maChuyen')
  getTripReviews(@Param('maChuyen') maChuyen: string) {
    return this.afterSales.getTripReviews(maChuyen);
  }
}
