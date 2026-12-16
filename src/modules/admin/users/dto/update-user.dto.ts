import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { UserStatus } from '../../../../../prisma/generated/client';

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Samira Rahman', maxLength: 100 })
  @IsString()
  @MaxLength(100)
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: '+8801712345678', maxLength: 20 })
  @IsString()
  @MaxLength(20)
  @IsOptional()
  phoneNumber?: string;

  @ApiPropertyOptional({ enum: UserStatus, description: 'Account status only; admin role and credentials cannot be changed here.' })
  @IsEnum(UserStatus)
  @IsOptional()
  status?: UserStatus;
}
