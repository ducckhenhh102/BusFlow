import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class CancelTicketDto {
  @IsUUID()
  maVe: string;

  @IsOptional()
  @IsString()
  lyDo?: string;
}

export class RescheduleTicketDto {
  @IsUUID()
  maVe: string;

  @IsUUID()
  maChuyenMoi: string;

  @IsUUID()
  maGheMoi: string;

  @IsUUID()
  maTramLenMoi: string;

  @IsUUID()
  maTramXuongMoi: string;

  @IsOptional()
  @IsString()
  lyDo?: string;
}

export class DecisionAfterSalesDto {
  @IsIn(['APPROVE', 'REJECT'])
  decision: 'APPROVE' | 'REJECT';

  @IsOptional()
  @IsString()
  lyDo?: string;
}

export class CreateReviewDto {
  @IsUUID()
  maVe: string;

  @IsInt()
  @Min(1)
  @Max(5)
  soSao: number;

  @IsOptional()
  @IsString()
  noiDung?: string;
}
