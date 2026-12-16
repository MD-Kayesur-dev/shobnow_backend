import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsEnum,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';
import { OtpType } from '../../../../prisma/generated/client';

export class ResendOtpDto {
  @ApiProperty({ example: 'john.doe@example.com' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ enum: OtpType, example: OtpType.ACCOUNT_VERIFY })
  @IsEnum(OtpType)
  @IsNotEmpty()
  type: OtpType;

  @ApiProperty({
    required: false,
    description: 'Required when resending a login OTP',
  })
  @IsOptional()
  @IsString()
  @Length(32, 100)
  challengeId?: string;
}
