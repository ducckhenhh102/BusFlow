import { Controller, Get, UseGuards } from '@nestjs/common';
import { VaiTro } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Roles, RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import { NotificationsService } from './notifications.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(VaiTro.HANH_KHACH)
@Controller('api/v1')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('notifications/my')
  getMyNotifications(@CurrentUser() user: JwtPayload) {
    return this.notifications.getMyNotifications(user.sub);
  }

  @Get('loyalty/my')
  getMyLoyalty(@CurrentUser() user: JwtPayload) {
    return this.notifications.getMyLoyalty(user.sub);
  }
}
