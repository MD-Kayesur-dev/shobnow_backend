import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';
import { BrandVerificationStatus } from '../../../../../prisma/generated/client';

export class CreateBrandDto {
  @ApiProperty({
    example: 'Apple',
    description: 'Unique brand name (slug is auto-generated from this)',
    maxLength: 150,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @ApiPropertyOptional({ example: 'United States', maxLength: 100 })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  @Transform(({ value }) => (value === '' ? null : value))
  country?: string | null;

  @ApiPropertyOptional({ example: 'https://www.apple.com', maxLength: 500 })
  @IsUrl({ require_protocol: true })
  @IsOptional()
  @MaxLength(500)
  @Transform(({ value }) => (value === '' ? null : value))
  website?: string | null;

  @ApiPropertyOptional({ example: 'Consumer electronics and software brand.' })
  @IsString()
  @IsOptional()
  @MaxLength(5000)
  @Transform(({ value }) => (value === '' ? null : value))
  description?: string | null;

  @ApiPropertyOptional({
    enum: BrandVerificationStatus,
    default: BrandVerificationStatus.UNVERIFIED,
    description: 'Whether the brand information has been verified by an admin',
  })
  @IsEnum(BrandVerificationStatus)
  @IsOptional()
  verificationStatus?: BrandVerificationStatus;

  @ApiPropertyOptional({
    example: true,
    default: true,
    description: 'Whether the brand is active',
  })
  @Transform(({ value, obj, key }) => {
    // Multipart fields arrive as strings. Read the raw field from `obj` because
    // ValidationPipe's implicit Boolean conversion turns the string "false"
    // into true before this transform runs.
    const rawValue = obj && key in obj ? obj[key] : value;
    if (rawValue === undefined || rawValue === null || rawValue === '') {
      return undefined;
    }
    if (rawValue === true || rawValue === 'true' || rawValue === '1') {
      return true;
    }
    if (rawValue === false || rawValue === 'false' || rawValue === '0') {
      return false;
    }
    return rawValue;
  })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
