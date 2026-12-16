import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsEnum,
  Matches,
  IsOptional,
  Length,
} from 'class-validator';
import { OtpType } from '../../../../prisma/generated/client';

export class VerifyOtpDto {
  @ApiProperty({ example: 'john.doe@example.com' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ example: '123456', pattern: '^\\d{6}$' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{6}$/)
  code: string;

  @ApiProperty({ enum: OtpType, example: OtpType.ACCOUNT_VERIFY })
  @IsEnum(OtpType)
  @IsNotEmpty()
  type: OtpType;

  @ApiProperty({
    required: false,
    description: 'Required for login OTP verification',
  })
  @IsOptional()
  @IsString()
  @Length(32, 100)
  challengeId?: string;
}
