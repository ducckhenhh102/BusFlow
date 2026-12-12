import { IsEmail, IsOptional, IsString, Matches, MinLength } from 'class-validator';

export class RegisterDto {
  @IsString()
  @MinLength(2)
  hoTen: string;

  @IsString()
  @Matches(/^[0-9]{9,15}$/)
  soDienThoai: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsString()
  @MinLength(8)
  matKhau: string;
}

export class LoginDto {
  @IsString()
  @MinLength(2)
  tenDangNhap: string;

  @IsString()
  @MinLength(1)
  matKhau: string;
}

export class RefreshDto {
  @IsString()
  refreshToken: string;
}
