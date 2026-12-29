import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { KenhBan, PhuongThucThanhToan } from '@prisma/client';

export class SearchTripsQueryDto {
  @IsUUID()
  fromStopId: string;

  @IsUUID()
  toStopId: string;

  @IsString()
  date: string;

  @IsOptional()
  @IsString()
  loaiXe?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxPrice?: number;

  @IsOptional()
  @IsIn(['recommended', 'price', 'time'])
  sort?: 'recommended' | 'price' | 'time';
}

export class CreateHoldDto {
  @IsUUID()
  maChuyen: string;

  @IsUUID()
  maTramLen: string;

  @IsUUID()
  maTramXuong: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  maGheList: string[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  diemSuDung?: number;
}

export class WalkInCustomerDto {
  @IsString()
  @MinLength(2)
  hoTen: string;

  @IsString()
  @Matches(/^(\+84|0)[0-9\s-]{8,15}$/, {
    message: 'soDienThoai không đúng định dạng số điện thoại hợp lệ',
  })
  soDienThoai: string;

  @IsOptional()
  @IsEmail()
  email?: string;
}

export class CounterBookingDto {
  @IsUUID()
  maChuyen: string;

  @IsUUID()
  maTramLen: string;

  @IsUUID()
  maTramXuong: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  maGheList: string[];

  @IsIn([KenhBan.TAI_QUAY, KenhBan.DAI_LY])
  kenhBan: KenhBan;

  @IsEnum(PhuongThucThanhToan)
  phuongThuc: PhuongThucThanhToan;

  @IsOptional()
  @ValidateNested()
  @Type(() => WalkInCustomerDto)
  khachHang?: WalkInCustomerDto;
}
