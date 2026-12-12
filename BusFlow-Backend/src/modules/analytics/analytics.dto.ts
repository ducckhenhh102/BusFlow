import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class AnalyticsQueryDto {
  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;

  @IsOptional()
  @IsString()
  maTuyen?: string;
}

export class RejectProposalDto {
  @IsString()
  @IsNotEmpty()
  lyDoTuChoi: string;
}
