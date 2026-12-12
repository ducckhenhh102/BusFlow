import { Type } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { LoaiPhuThuPhat, TrangThaiHangKyGui } from '@prisma/client';

export class CreateCargoDto {
  @IsUUID()
  maChuyen: string;

  @IsOptional()
  @IsUUID()
  maDatVe?: string;

  @IsString()
  @IsNotEmpty()
  nguoiGui: string;

  @IsString()
  @IsNotEmpty()
  sdtNguoiGui: string;

  @IsString()
  @IsNotEmpty()
  nguoiNhan: string;

  @IsString()
  @IsNotEmpty()
  sdtNguoiNhan: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.1)
  khoiLuong: number;
}

export class UpdateCargoStatusDto {
  @IsEnum(TrangThaiHangKyGui)
  trangThai: TrangThaiHangKyGui;
}

export class CreateSurchargeDto {
  @IsUUID()
  maChuyen: string;

  @IsOptional()
  @IsUUID()
  maVe?: string;

  @IsEnum(LoaiPhuThuPhat)
  loai: LoaiPhuThuPhat;

  @IsString()
  @IsNotEmpty()
  lyDo: string;

  @Type(() => Number)
  @IsNumber()
  @Min(1000)
  soTien: number;
}
