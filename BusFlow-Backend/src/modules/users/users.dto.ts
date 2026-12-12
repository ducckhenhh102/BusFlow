import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { ChucVu, HangBangLai, TrangThaiNhanSu, TrangThaiTaiKhoan, VaiTro } from '@prisma/client';

export class CreateStaffDto {
  @IsString()
  @IsNotEmpty()
  hoTen: string;

  @IsEnum(ChucVu)
  chucVu: ChucVu;

  @IsString()
  @IsNotEmpty()
  phongBan: string;

  @IsString()
  @IsNotEmpty()
  soDienThoai: string;

  @IsOptional()
  @IsEnum(HangBangLai)
  hangBangLai?: HangBangLai;

  @IsOptional()
  @IsDateString()
  ngayHetHanBang?: string;
}

export class UpdateStaffDto {
  @IsOptional()
  @IsString()
  hoTen?: string;

  @IsOptional()
  @IsEnum(ChucVu)
  chucVu?: ChucVu;

  @IsOptional()
  @IsString()
  phongBan?: string;

  @IsOptional()
  @IsString()
  soDienThoai?: string;

  @IsOptional()
  @IsEnum(HangBangLai)
  hangBangLai?: HangBangLai;

  @IsOptional()
  @IsDateString()
  ngayHetHanBang?: string;

  @IsOptional()
  @IsEnum(TrangThaiNhanSu)
  trangThaiNhanSu?: TrangThaiNhanSu;
}

export class UpdateUserRoleDto {
  @IsOptional()
  @IsEnum(VaiTro)
  vaiTro?: VaiTro;

  @IsOptional()
  @IsEnum(TrangThaiTaiKhoan)
  trangThai?: TrangThaiTaiKhoan;
}
