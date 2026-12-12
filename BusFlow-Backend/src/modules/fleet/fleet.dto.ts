import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { LoaiGhe, LoaiXe, TrangThaiBaoTri, TrangThaiXe } from '@prisma/client';

export class CreateVehicleDto {
  @IsString()
  @MinLength(4)
  bienSo: string;

  @IsEnum(LoaiXe)
  loaiXe: LoaiXe;

  @IsDateString()
  hanDangKiem: string;

  @IsNumber()
  @Min(0)
  taiTrongKhoangHang: number;
}

export class UpdateVehicleDto {
  @IsOptional()
  @IsDateString()
  hanDangKiem?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  taiTrongKhoangHang?: number;

  @IsOptional()
  @IsEnum(TrangThaiXe)
  trangThai?: TrangThaiXe;

  @IsOptional()
  @IsEnum(TrangThaiBaoTri)
  trangThaiBaoTri?: TrangThaiBaoTri;
}

export class SeatItemDto {
  @IsString()
  @MinLength(1)
  soGhe: string;

  @IsEnum(LoaiGhe)
  loaiGhe: LoaiGhe;

  @IsString()
  viTri: string;

  @IsInt()
  @Min(1)
  tang: number;

  @IsInt()
  @Min(1)
  hang: number;

  @IsInt()
  @Min(1)
  cot: number;
}

export class ReplaceSeatsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SeatItemDto)
  seats: SeatItemDto[];
}
