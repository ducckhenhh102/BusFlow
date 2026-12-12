import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ChucVu, VaiTro } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { Roles, RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import { BackupService } from './backup.service';

@Controller('api/v1/admin/backups')
@UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
@Roles(VaiTro.ADMIN)
@Positions(ChucVu.ADMIN)
export class BackupController {
  constructor(private readonly backup: BackupService) {}

  @Post('run')
  runBackup(@CurrentUser() user: JwtPayload) {
    return this.backup.runBackup(user.sub);
  }

  @Get()
  listBackups() {
    return this.backup.listBackups();
  }
}
