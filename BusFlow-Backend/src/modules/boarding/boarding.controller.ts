import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { ChucVu, VaiTro } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { Roles, RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import { ScanQrDto } from './boarding.dto';
import { BoardingService } from './boarding.service';

@UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
@Roles(VaiTro.TAI_XE_PHU_XE, VaiTro.ADMIN)
@Positions(ChucVu.TAI_XE, ChucVu.PHU_XE)
@Controller('api/v1/boarding')
export class BoardingController {
  constructor(private readonly boarding: BoardingService) {}

  @Get('my-trips')
  getMyTrips(@CurrentUser() user: JwtPayload) {
    return this.boarding.getMyTrips(user.sub);
  }

  @Get('trips/:maChuyen/manifest')
  getManifest(@Param('maChuyen') maChuyen: string, @CurrentUser() user: JwtPayload) {
    return this.boarding.getManifest(maChuyen, user.sub);
  }

  @Post('trips/:maChuyen/scan')
  @HttpCode(200)
  scanQr(
    @Param('maChuyen') maChuyen: string,
    @Body() dto: ScanQrDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.boarding.scanQr(maChuyen, dto.maQR, user.sub);
  }

  @Post('trips/:maChuyen/depart')
  @HttpCode(200)
  departTrip(@Param('maChuyen') maChuyen: string, @CurrentUser() user: JwtPayload) {
    return this.boarding.departTrip(maChuyen, user.sub);
  }

  @Post('trips/:maChuyen/complete')
  @HttpCode(200)
  completeTrip(@Param('maChuyen') maChuyen: string, @CurrentUser() user: JwtPayload) {
    return this.boarding.completeTrip(maChuyen, user.sub);
  }
}
