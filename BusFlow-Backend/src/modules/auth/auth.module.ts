import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { PositionsGuard } from '../../middleware/positions.guard';
import { RolesGuard } from '../../middleware/roles.guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Global()
@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, RolesGuard, PositionsGuard],
  exports: [JwtModule, JwtAuthGuard, RolesGuard, PositionsGuard],
})
export class AuthModule {}
