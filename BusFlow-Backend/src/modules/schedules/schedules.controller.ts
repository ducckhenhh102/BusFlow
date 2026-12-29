import { Body, Controller, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ChucVu } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import {
  AssignCrewDto,
  CancelTripDto,
  CreateRecurringScheduleDto,
  CreateScheduleDto,
  SwapVehicleDto,
  UpdateDisruptionDto,
  UpdateScheduleStatusDto,
} from './schedules.dto';
import { SchedulesService } from './schedules.service';

@UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
@Controller('api/v1/schedules')
export class SchedulesController {
  constructor(private readonly schedules: SchedulesService) {}

  @Positions(ChucVu.DIEU_HANH, ChucVu.DOI_XE, ChucVu.BAN_VE, ChucVu.LANH_DAO)
  @Get()
  listSchedules() {
    return this.schedules.listSchedules();
  }

  @Positions(ChucVu.DIEU_HANH, ChucVu.LANH_DAO)
  @Get('surge-suggestions')
  getSurgeSuggestions() {
    return this.schedules.getSurgeSuggestions();
  }

  @Positions(ChucVu.DIEU_HANH)
  @Post()
  createSchedule(@Body() dto: CreateScheduleDto, @CurrentUser() user: JwtPayload) {
    return this.schedules.createSchedule(dto, user.sub);
  }

  @Positions(ChucVu.DIEU_HANH)
  @Post('recurring')
  createRecurring(@Body() dto: CreateRecurringScheduleDto, @CurrentUser() user: JwtPayload) {
    return this.schedules.createRecurring(dto, user.sub);
  }

  @Positions(ChucVu.DIEU_HANH)
  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateScheduleStatusDto, @CurrentUser() user: JwtPayload) {
    return this.schedules.updateStatus(id, dto, user.sub);
  }

  @Positions(ChucVu.DIEU_HANH, ChucVu.DOI_XE, ChucVu.LANH_DAO)
  @Get(':id/eligible-crew')
  getEligibleCrew(@Param('id') id: string) {
    return this.schedules.getEligibleCrew(id);
  }

  @Positions(ChucVu.DIEU_HANH)
  @Post(':id/assignments')
  assignCrew(@Param('id') id: string, @Body() dto: AssignCrewDto, @CurrentUser() user: JwtPayload) {
    return this.schedules.assignCrew(id, dto, user.sub);
  }

  @Positions(ChucVu.DIEU_HANH)
  @HttpCode(200)
  @Post(':id/swap-vehicle')
  swapVehicle(@Param('id') id: string, @Body() dto: SwapVehicleDto, @CurrentUser() user: JwtPayload) {
    return this.schedules.swapVehicle(id, dto, user.sub);
  }

  @Positions(ChucVu.DIEU_HANH)
  @Patch(':id/disruption')
  updateDisruption(@Param('id') id: string, @Body() dto: UpdateDisruptionDto, @CurrentUser() user: JwtPayload) {
    return this.schedules.updateScheduleDisruption(id, dto, user.sub);
  }

  @Positions(ChucVu.DIEU_HANH)
  @HttpCode(200)
  @Post(':id/cancel')
  cancelTrip(@Param('id') id: string, @Body() dto: CancelTripDto, @CurrentUser() user: JwtPayload) {
    return this.schedules.cancelTrip(id, dto, user.sub);
  }
}
