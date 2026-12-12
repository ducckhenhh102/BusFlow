import { Body, Controller, Get, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { ChucVu } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import { CreateRouteDto, CreateStopDto, ReplaceRouteStopsDto, UpdateRouteDto, UpdateStopDto } from './routes.dto';
import { RoutesService } from './routes.service';

@Controller('api/v1')
export class RoutesController {
  constructor(private readonly routes: RoutesService) {}

  @Get('stops')
  listStops() {
    return this.routes.listStops();
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Positions(ChucVu.DIEU_HANH)
  @Post('stops')
  createStop(@Body() dto: CreateStopDto, @CurrentUser() user: JwtPayload) {
    return this.routes.createStop(dto, user.sub);
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Positions(ChucVu.DIEU_HANH)
  @Patch('stops/:id')
  updateStop(@Param('id') id: string, @Body() dto: UpdateStopDto, @CurrentUser() user: JwtPayload) {
    return this.routes.updateStop(id, dto, user.sub);
  }

  @Get('routes')
  listActiveRoutes() {
    return this.routes.listActiveRoutes();
  }

  @Get('routes/:id/stops')
  getRouteStops(@Param('id') id: string) {
    return this.routes.getRouteStops(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Positions(ChucVu.DIEU_HANH)
  @Post('routes')
  createRoute(@Body() dto: CreateRouteDto, @CurrentUser() user: JwtPayload) {
    return this.routes.createRoute(dto, user.sub);
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Positions(ChucVu.DIEU_HANH)
  @Patch('routes/:id')
  updateRoute(@Param('id') id: string, @Body() dto: UpdateRouteDto, @CurrentUser() user: JwtPayload) {
    return this.routes.updateRoute(id, dto, user.sub);
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Positions(ChucVu.DIEU_HANH)
  @Put('routes/:id/stops')
  replaceRouteStops(@Param('id') id: string, @Body() dto: ReplaceRouteStopsDto, @CurrentUser() user: JwtPayload) {
    return this.routes.replaceRouteStops(id, dto, user.sub);
  }
}
