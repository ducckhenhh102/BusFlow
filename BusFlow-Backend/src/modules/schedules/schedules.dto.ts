import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { NhiemVuChuyen, TrangThaiChuyenXe } from '@prisma/client';

export class CreateScheduleDto {
  @IsUUID()
  maTuyen: string;

  @IsUUID()
  maXe: string;

  @IsDateString()
  gioKhoiHanh: string;

  @IsOptional()
  @IsDateString()
  gioDenDuKien?: string;

  @IsNumber()
  @Min(1000)
  giaVeCoBan: number;

  @IsOptional()
  @IsString()
  congDon?: string;

  @IsOptional()
  @IsIn([TrangThaiChuyenXe.NHAP, TrangThaiChuyenXe.MO_BAN])
  trangThai?: TrangThaiChuyenXe;
}

export class CreateRecurringScheduleDto {
  @IsUUID()
  maTuyen: string;

  @IsUUID()
  maXe: string;

  @IsDateString()
  startDate: string;

  @IsInt()
  @Min(1)
  @Max(30)
  repeatDays: number;

  @IsInt()
  @Min(1)
  @Max(7)
  intervalDays: number;

  @IsNumber()
  @Min(1000)
  giaVeCoBan: number;

  @IsOptional()
  @IsString()
  congDon?: string;
}

export class UpdateScheduleStatusDto {
  @IsEnum(TrangThaiChuyenXe)
  trangThai: TrangThaiChuyenXe;
}

export class AssignmentItemDto {
  @IsUUID()
  maNhanVien: string;

  @IsEnum(NhiemVuChuyen)
  nhiemVu: NhiemVuChuyen;
}

export class AssignCrewDto {
  @ValidateIf((o) => o.expectedVersion !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  expectedVersion?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AssignmentItemDto)
  assignments: AssignmentItemDto[];
}

export class SwapVehicleDto {
  @IsUUID()
  maXeMoi: string;

  @IsString()
  @MinLength(3)
  lyDo: string;
}

export class UpdateDisruptionDto {
  @IsOptional()
  @IsDateString()
  gioKhoiHanh?: string;

  @IsOptional()
  @IsString()
  congDon?: string;

  @IsString()
  @MinLength(3)
  lyDo: string;
}

export class CancelTripDto {
  @IsString()
  @MinLength(3)
  lyDo: string;
}
