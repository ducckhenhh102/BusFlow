import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ChucVu, VaiTro } from '@prisma/client';
import { JwtPayload, ROLES_KEY } from '../modules/rbac/perms';

export const Roles = (...roles: VaiTro[]) => SetMetadata(ROLES_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<VaiTro[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;
    const user = context.switchToHttp().getRequest().user as JwtPayload | undefined;
    if (!user) return false;
    if (user.chucVu === ChucVu.ADMIN || required.includes(user.vaiTro)) return true;
    throw new ForbiddenException({ code: 'FORBIDDEN_ROLE', message: 'Không có quyền truy cập vai trò này' });
  }
}
