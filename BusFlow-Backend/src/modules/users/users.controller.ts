import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ChucVu, VaiTro } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { Roles, RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import { CreateStaffDto, UpdateStaffDto, UpdateUserRoleDto } from './users.dto';
import { UsersService } from './users.service';

@UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
@Controller('api/v1')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('hr/staff')
  @Roles(VaiTro.ADMIN, VaiTro.DIEU_HANH)
  @Positions(ChucVu.NHAN_SU, ChucVu.DIEU_HANH, ChucVu.LANH_DAO)
  listStaff() {
    return this.users.listStaff();
  }

  @Post('hr/staff')
  @Roles(VaiTro.ADMIN)
  @Positions(ChucVu.NHAN_SU)
  createStaff(@Body() dto: CreateStaffDto, @CurrentUser() user: JwtPayload) {
    return this.users.createStaff(dto, user.sub);
  }

  @Patch('hr/staff/:id')
  @Roles(VaiTro.ADMIN)
  @Positions(ChucVu.NHAN_SU)
  updateStaff(@Param('id') id: string, @Body() dto: UpdateStaffDto, @CurrentUser() user: JwtPayload) {
    return this.users.updateStaff(id, dto, user.sub);
  }

  @Get('hr/drivers/expiring-licenses')
  @Roles(VaiTro.ADMIN, VaiTro.DIEU_HANH)
  @Positions(ChucVu.NHAN_SU, ChucVu.DIEU_HANH, ChucVu.LANH_DAO)
  getExpiringLicenses(@Query('days') days?: string) {
    return this.users.getExpiringLicenses(days ? Number(days) : 30);
  }

  @Patch('admin/users/:id/role')
  @Roles(VaiTro.ADMIN)
  @Positions(ChucVu.ADMIN)
  updateUserRole(@Param('id') id: string, @Body() dto: UpdateUserRoleDto, @CurrentUser() user: JwtPayload) {
    return this.users.updateUserRole(id, dto, user.sub);
  }
}
