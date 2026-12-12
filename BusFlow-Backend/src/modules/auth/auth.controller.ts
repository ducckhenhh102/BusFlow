import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ChucVu } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import { LoginDto, RefreshDto, RegisterDto } from './auth.dto';
import { AuthService } from './auth.service';

@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Post('refresh')
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: JwtPayload) {
    return this.auth.getProfile(user.sub);
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Positions(ChucVu.DIEU_HANH)
  @Get('test-ops-only')
  testOpsOnly(@CurrentUser() user: JwtPayload) {
    return { ok: true, user };
  }
}
