import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ChucVu } from '@prisma/client';
import { JwtPayload, POSITIONS_KEY } from '../modules/rbac/perms';

export const Positions = (...positions: ChucVu[]) => SetMetadata(POSITIONS_KEY, positions);

@Injectable()
export class PositionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<ChucVu[]>(POSITIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;
    const user = context.switchToHttp().getRequest().user as JwtPayload | undefined;
    if (!user) return false;
    if (user.chucVu === ChucVu.ADMIN) return true;
    if (user.chucVu && required.includes(user.chucVu)) return true;
    throw new ForbiddenException({ code: 'FORBIDDEN_POSITION', message: 'Chức vụ không được phép thực hiện thao tác này' });
  }
}
