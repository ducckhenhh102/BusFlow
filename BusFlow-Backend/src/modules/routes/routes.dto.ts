import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { TrangThaiKhaiThac } from '@prisma/client';

export class CreateStopDto {
  @IsString()
  @MinLength(2)
  tenTram: string;

  @IsString()
  @MinLength(2)
  diaChi: string;

  @IsString()
  @MinLength(2)
  tinhThanh: string;
}

export class UpdateStopDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  tenTram?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  diaChi?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  tinhThanh?: string;

  @IsOptional()
  @IsEnum(TrangThaiKhaiThac)
  trangThai?: TrangThaiKhaiThac;
}

export class CreateRouteDto {
  @IsString()
  @MinLength(2)
  maTuyenCode: string;

  @IsString()
  @MinLength(2)
  benDi: string;

  @IsString()
  @MinLength(2)
  benDen: string;

  @IsInt()
  @Min(1)
  cuLy: number;

  @IsNumber()
  @Min(1000)
  giaToiThieu: number;

  @IsNumber()
  @Min(1000)
  giaToiDa: number;
}

export class UpdateRouteDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  benDi?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  benDen?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  cuLy?: number;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  giaToiThieu?: number;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  giaToiDa?: number;

  @IsOptional()
  @IsEnum(TrangThaiKhaiThac)
  trangThai?: TrangThaiKhaiThac;
}

export class RouteStopItemDto {
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  kmTichLuy?: number;

  @IsUUID()
  maTram: string;

  @IsInt()
  @Min(1)
  thuTuDung: number;

  @IsInt()
  @Min(0)
  thoiGianDuKienPhut: number;

  @IsNumber()
  @Min(0)
  giaTichLuyTuDau: number;
}

export class ReplaceRouteStopsDto {
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => RouteStopItemDto)
  stops: RouteStopItemDto[];
}
