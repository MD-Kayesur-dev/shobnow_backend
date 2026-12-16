import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MaxLength,
} from 'class-validator';
import { BannerStatus } from '../../../../prisma/generated/client';

export class CreateBannerDto {
  @ApiPropertyOptional({ example: 'Black Friday Sale' })
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsString()
  @MaxLength(150)
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({ example: 'Up to 40% off selected products' })
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsString()
  @MaxLength(300)
  @IsOptional()
  subtitle?: string;

  @ApiPropertyOptional({
    enum: [1, 2, 3, 4],
    example: 1,
    description: 'Fixed slot position. Each position can contain one banner per type.',
  })
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2, 3, 4])
  @IsOptional()
  position?: number;

  @ApiPropertyOptional({
    example: 1,
    minimum: 1,
    description: 'Display order; lower values appear earlier in the banner list.',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  sortOrder?: number;

  @ApiPropertyOptional({
    enum: BannerStatus,
    example: BannerStatus.ACTIVE,
    default: BannerStatus.ACTIVE,
  })
  @Transform(({ value, obj, key }) => {
    const raw = obj && key in obj ? obj[key] : value;
    return raw === '' ? undefined : raw;
  })
  @IsEnum(BannerStatus)
  @IsOptional()
  status?: BannerStatus;

  @ApiPropertyOptional({ example: '/collections/black-friday' })
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  targetUrl?: string;

  @ApiPropertyOptional({ example: '2026-11-25T00:00:00.000Z' })
  @IsDateString()
  @IsOptional()
  startsAt?: string;

  @ApiPropertyOptional({ example: '2026-12-02T00:00:00.000Z' })
  @IsDateString()
  @IsOptional()
  endsAt?: string;
}
