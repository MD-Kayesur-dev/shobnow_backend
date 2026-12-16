import { IsDateString, IsIP, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class BlockIpDto {
  @IsIP()
  ipAddress: string;

  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
