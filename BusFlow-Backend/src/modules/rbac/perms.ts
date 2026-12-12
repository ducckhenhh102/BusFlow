import { ChucVu, VaiTro } from '@prisma/client';

export interface JwtPayload {
  sub: string;
  tenDangNhap: string;
  vaiTro: VaiTro;
  chucVu?: ChucVu;
  maNhanVien?: string;
  maKhachHang?: string;
}

export const ROLES_KEY = 'busflow_roles';
export const POSITIONS_KEY = 'busflow_positions';
