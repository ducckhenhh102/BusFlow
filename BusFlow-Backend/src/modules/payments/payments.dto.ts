import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { PhuongThucThanhToan } from '@prisma/client';

export class CreateCheckoutDto {
  @IsUUID()
  maDatVe: string;

  @IsEnum(PhuongThucThanhToan)
  phuongThuc: PhuongThucThanhToan;
}

export class PaymentWebhookDto {
  @IsUUID()
  maDatVe: string;

  @IsString()
  maGiaoDich: string;

  @IsNumber()
  @Min(0)
  soTien: number;

  @IsOptional()
  @IsString()
  trangThai?: string;
}
