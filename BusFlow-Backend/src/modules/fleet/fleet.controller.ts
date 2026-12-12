import { Body, Controller, Get, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { ChucVu } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import { CreateVehicleDto, ReplaceSeatsDto, UpdateVehicleDto } from './fleet.dto';
import { FleetService } from './fleet.service';

@UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
@Controller('api/v1/vehicles')
export class FleetController {
  constructor(private readonly fleet: FleetService) {}

  @Positions(ChucVu.DOI_XE, ChucVu.DIEU_HANH, ChucVu.BAN_VE, ChucVu.LANH_DAO)
  @Get()
  listVehicles() {
    return this.fleet.listVehicles();
  }

  @Positions(ChucVu.DOI_XE, ChucVu.DIEU_HANH, ChucVu.BAN_VE, ChucVu.LANH_DAO)
  @Get(':id/seats')
  getVehicleSeats(@Param('id') id: string) {
    return this.fleet.getVehicleSeats(id);
  }

  @Positions(ChucVu.DOI_XE, ChucVu.DIEU_HANH)
  @Post()
  createVehicle(@Body() dto: CreateVehicleDto, @CurrentUser() user: JwtPayload) {
    return this.fleet.createVehicle(dto, user.sub);
  }

  @Positions(ChucVu.DOI_XE, ChucVu.DIEU_HANH)
  @Patch(':id')
  updateVehicle(@Param('id') id: string, @Body() dto: UpdateVehicleDto, @CurrentUser() user: JwtPayload) {
    return this.fleet.updateVehicle(id, dto, user.sub);
  }

  @Positions(ChucVu.DOI_XE, ChucVu.DIEU_HANH)
  @Put(':id/seats')
  replaceSeats(@Param('id') id: string, @Body() dto: ReplaceSeatsDto, @CurrentUser() user: JwtPayload) {
    return this.fleet.replaceSeats(id, dto, user.sub);
  }
}
