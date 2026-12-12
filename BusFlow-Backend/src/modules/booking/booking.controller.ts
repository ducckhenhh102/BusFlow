import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ChucVu, VaiTro } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { Roles, RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import { CounterBookingDto, CreateHoldDto, SearchTripsQueryDto } from './booking.dto';
import { BookingService } from './booking.service';

@Controller('api/v1')
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Get('trips/search')
  searchTrips(@Query() query: SearchTripsQueryDto) {
    return this.bookingService.searchTrips(query);
  }

  @Get('trips/:maChuyen/seats')
  getSeatMap(
    @Param('maChuyen') maChuyen: string,
    @Query('fromStopId') fromStopId: string,
    @Query('toStopId') toStopId: string,
  ) {
    return this.bookingService.getSeatMap(maChuyen, fromStopId, toStopId);
  }

  @Post('bookings/hold')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(VaiTro.HANH_KHACH)
  createHold(@Body() dto: CreateHoldDto, @CurrentUser() user: JwtPayload) {
    return this.bookingService.createHold(dto, user.sub);
  }

  @Post('bookings/counter')
  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Roles(VaiTro.BAN_VE, VaiTro.ADMIN)
  @Positions(ChucVu.BAN_VE)
  createCounterBooking(@Body() dto: CounterBookingDto, @CurrentUser() user: JwtPayload) {
    return this.bookingService.createCounterBooking(dto, user.sub);
  }

  @Delete('bookings/:maDatVe/hold')
  @UseGuards(JwtAuthGuard)
  releaseHold(@Param('maDatVe') maDatVe: string, @CurrentUser() user: JwtPayload) {
    return this.bookingService.releaseHold(maDatVe, user.sub);
  }
}
