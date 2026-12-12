import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TrangThaiNhanSu, TrangThaiTaiKhoan, VaiTro } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../config/db';
import { loadEnv } from '../../config/env';
import { JwtPayload } from '../rbac/perms';
import { LoginDto, RegisterDto } from './auth.dto';
import { signTokenPair } from './tokens';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  private buildProfile(user: {
    maNguoiDung: string;
    tenDangNhap: string;
    vaiTro: VaiTro;
    nhanVien?: { maNhanVien: string; hoTen: string; chucVu: any; trangThaiNhanSu: TrangThaiNhanSu } | null;
    khachHang?: { maKhachHang: string; hoTen: string } | null;
  }) {
    return {
      maNguoiDung: user.maNguoiDung,
      tenDangNhap: user.tenDangNhap,
      vaiTro: user.vaiTro,
      chucVu: user.nhanVien?.chucVu ?? null,
      maNhanVien: user.nhanVien?.maNhanVien ?? null,
      maKhachHang: user.khachHang?.maKhachHang ?? null,
      hoTen: user.nhanVien?.hoTen ?? user.khachHang?.hoTen ?? user.tenDangNhap,
    };
  }

  async register(dto: RegisterDto) {
    const existing = await this.prisma.nguoiDung.findUnique({
      where: { tenDangNhap: dto.soDienThoai },
    });
    if (existing) {
      throw new ConflictException({ code: 'PHONE_EXISTS', message: 'Số điện thoại đã được đăng ký' });
    }

    const matKhauHash = await bcrypt.hash(dto.matKhau, 10);
    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.nguoiDung.create({
        data: {
          tenDangNhap: dto.soDienThoai,
          matKhauHash,
          vaiTro: VaiTro.HANH_KHACH,
        },
      });
      const kh = await tx.khachHang.create({
        data: {
          maNguoiDung: user.maNguoiDung,
          hoTen: dto.hoTen,
          soDienThoai: dto.soDienThoai,
          email: dto.email ?? null,
        },
      });
      return { user, kh };
    });

    const payload: JwtPayload = {
      sub: created.user.maNguoiDung,
      tenDangNhap: created.user.tenDangNhap,
      vaiTro: created.user.vaiTro,
      maKhachHang: created.kh.maKhachHang,
    };
    const tokens = await signTokenPair(this.jwt, payload);
    return {
      ...tokens,
      user: {
        maNguoiDung: created.user.maNguoiDung,
        tenDangNhap: created.user.tenDangNhap,
        vaiTro: created.user.vaiTro,
        chucVu: null,
        maNhanVien: null,
        maKhachHang: created.kh.maKhachHang,
        hoTen: created.kh.hoTen,
      },
    };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.nguoiDung.findUnique({
      where: { tenDangNhap: dto.tenDangNhap },
      include: { nhanVien: true, khachHang: true },
    });
    if (
      !user ||
      user.trangThai !== TrangThaiTaiKhoan.HOAT_DONG ||
      (user.nhanVien && user.nhanVien.trangThaiNhanSu === TrangThaiNhanSu.NGHI_VIEC)
    ) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Thông tin đăng nhập không đúng' });
    }
    const ok = await bcrypt.compare(dto.matKhau, user.matKhauHash);
    if (!ok) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Thông tin đăng nhập không đúng' });
    }

    const payload: JwtPayload = {
      sub: user.maNguoiDung,
      tenDangNhap: user.tenDangNhap,
      vaiTro: user.vaiTro,
      chucVu: user.nhanVien?.chucVu,
      maNhanVien: user.nhanVien?.maNhanVien,
      maKhachHang: user.khachHang?.maKhachHang,
    };
    const tokens = await signTokenPair(this.jwt, payload);
    return { ...tokens, user: this.buildProfile(user) };
  }

  async getProfile(maNguoiDung: string) {
    const user = await this.prisma.nguoiDung.findUnique({
      where: { maNguoiDung },
      include: { nhanVien: true, khachHang: true },
    });
    if (
      !user ||
      user.trangThai !== TrangThaiTaiKhoan.HOAT_DONG ||
      (user.nhanVien && user.nhanVien.trangThaiNhanSu === TrangThaiNhanSu.NGHI_VIEC)
    ) {
      throw new UnauthorizedException({ code: 'ACCOUNT_DISABLED', message: 'Tài khoản đã bị khóa hoặc ngừng hoạt động' });
    }
    return this.buildProfile(user);
  }

  async refresh(refreshToken: string) {
    let decoded: JwtPayload;
    try {
      const env = loadEnv();
      decoded = await this.jwt.verifyAsync<JwtPayload>(refreshToken, { secret: env.JWT_REFRESH_SECRET });
    } catch {
      throw new UnauthorizedException({ code: 'INVALID_REFRESH_TOKEN', message: 'Refresh token không hợp lệ' });
    }

    const user = await this.prisma.nguoiDung.findUnique({
      where: { maNguoiDung: decoded.sub },
      include: { nhanVien: true, khachHang: true },
    });
    if (
      !user ||
      user.trangThai !== TrangThaiTaiKhoan.HOAT_DONG ||
      (user.nhanVien && user.nhanVien.trangThaiNhanSu === TrangThaiNhanSu.NGHI_VIEC)
    ) {
      throw new UnauthorizedException({ code: 'ACCOUNT_DISABLED', message: 'Tài khoản đã bị khóa hoặc ngừng hoạt động' });
    }

    const payload: JwtPayload = {
      sub: user.maNguoiDung,
      tenDangNhap: user.tenDangNhap,
      vaiTro: user.vaiTro,
      chucVu: user.nhanVien?.chucVu,
      maNhanVien: user.nhanVien?.maNhanVien,
      maKhachHang: user.khachHang?.maKhachHang,
    };
    return signTokenPair(this.jwt, payload);
  }
}
