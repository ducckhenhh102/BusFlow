import { CanActivate, createParamDecorator, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { loadEnv } from '../config/env';
import { JwtPayload } from '../modules/rbac/perms';

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): JwtPayload => {
  const req = ctx.switchToHttp().getRequest();
  return req.user as JwtPayload;
});

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const authHeader: string | undefined = req.headers?.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Thiếu token xác thực' });
    }
    const token = authHeader.slice(7).trim();
    try {
      const env = loadEnv();
      const payload = await this.jwt.verifyAsync<JwtPayload>(token, { secret: env.JWT_SECRET });
      req.user = payload;
      return true;
    } catch {
      throw new UnauthorizedException({ code: 'INVALID_TOKEN', message: 'Token không hợp lệ hoặc đã hết hạn' });
    }
  }
}
