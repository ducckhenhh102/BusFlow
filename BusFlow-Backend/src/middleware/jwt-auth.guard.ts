import { PrismaService } from '../config/db';
import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { loadEnv } from '../config/env';
import { JwtPayload } from '../modules/rbac/perms';

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): JwtPayload => {
  const req = ctx.switchToHttp().getRequest();
  return req.user as JwtPayload;
});

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const authHeader: string | undefined = req.headers?.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Thiếu token xác thực' });
    }
    const token = authHeader.slice(7).trim();
    let payload: JwtPayload;
    try {
      const env = loadEnv();
      payload = await this.jwt.verifyAsync<JwtPayload>(token, { secret: env.JWT_SECRET });
    } catch {
      throw new UnauthorizedException({ code: 'INVALID_TOKEN', message: 'Token không hợp lệ hoặc đã hết hạn' });
    }
    const current = await this.prisma.nguoiDung.findUnique({
      where: { maNguoiDung: payload.sub },
      select: {
        trangThai: true,
        vaiTro: true,
        nhanVien: { select: { maNhanVien: true, chucVu: true, trangThaiNhanSu: true } },
        khachHang: { select: { maKhachHang: true } },
      },
    });
    if (
      !current ||
      current.trangThai !== 'HOAT_DONG' ||
      current.vaiTro !== payload.vaiTro ||
      (current.nhanVien && current.nhanVien.trangThaiNhanSu !== 'DANG_LAM_VIEC') ||
      current.nhanVien?.chucVu !== (payload.chucVu ?? undefined) ||
      current.nhanVien?.maNhanVien !== (payload.maNhanVien ?? undefined) ||
      current.khachHang?.maKhachHang !== (payload.maKhachHang ?? undefined)
    ) {
      throw new UnauthorizedException('Quyền truy cập đã thay đổi. Vui lòng đăng nhập lại.');
    }
    req.user = payload;
    return true;
  }
}
