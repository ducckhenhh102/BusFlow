import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ChucVu, VaiTro } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { Roles, RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import { CreateCargoDto, CreateSurchargeDto, UpdateCargoStatusDto } from './cargo.dto';
import { CargoService } from './cargo.service';

@UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
@Controller('api/v1')
export class CargoController {
  constructor(private readonly cargo: CargoService) {}

  @Post('cargo')
  @Roles(VaiTro.ADMIN, VaiTro.BAN_VE, VaiTro.DIEU_HANH)
  @Positions(ChucVu.KHO_HANG, ChucVu.BAN_VE)
  createCargo(@Body() dto: CreateCargoDto) {
    return this.cargo.createCargo(dto);
  }

  @Patch('cargo/:maHang/status')
  @Roles(VaiTro.ADMIN, VaiTro.BAN_VE, VaiTro.DIEU_HANH)
  @Positions(ChucVu.KHO_HANG, ChucVu.BAN_VE)
  updateCargoStatus(@Param('maHang') maHang: string, @Body() dto: UpdateCargoStatusDto) {
    return this.cargo.updateCargoStatus(maHang, dto);
  }

  @Get('cargo')
  @Roles(VaiTro.ADMIN, VaiTro.BAN_VE, VaiTro.DIEU_HANH, VaiTro.TAI_XE_PHU_XE)
  listCargo(@Query('maChuyen') maChuyen?: string) {
    return this.cargo.listCargo(maChuyen);
  }

  @Post('surcharges')
  @Roles(VaiTro.ADMIN, VaiTro.BAN_VE, VaiTro.TAI_XE_PHU_XE)
  @Positions(ChucVu.BAN_VE, ChucVu.TAI_XE, ChucVu.PHU_XE)
  createSurcharge(@Body() dto: CreateSurchargeDto, @CurrentUser() user: JwtPayload) {
    return this.cargo.createSurcharge(dto, user.sub);
  }

  @Get('surcharges')
  @Roles(VaiTro.ADMIN, VaiTro.BAN_VE, VaiTro.DIEU_HANH, VaiTro.TAI_XE_PHU_XE)
  listSurcharges(@Query('maChuyen') maChuyen?: string) {
    return this.cargo.listSurcharges(maChuyen);
  }
}
