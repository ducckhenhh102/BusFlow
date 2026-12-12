import { IsDateString, IsEnum, IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';
import { LoaiChinhSach } from '@prisma/client';

export class CreatePolicyDto {
  @IsEnum(LoaiChinhSach)
  loaiChinhSach: LoaiChinhSach;

  @IsString()
  @IsNotEmpty()
  maHieu: string;

  @IsObject()
  cauHinhJson: Record<string, unknown>;

  @IsDateString()
  hieuLucTu: string;

  @IsOptional()
  @IsDateString()
  hieuLucDen?: string;
}
