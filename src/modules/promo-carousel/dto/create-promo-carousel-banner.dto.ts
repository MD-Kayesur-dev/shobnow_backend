import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsDateString, IsEnum, IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PromoCarouselBannerStatus } from '../../../../prisma/generated/client';

export class CreatePromoCarouselBannerDto {
  @ApiPropertyOptional({ example: 'Festival Glamour Makeup Special' })
  @Transform(({ value }) => value === '' ? undefined : value)
  @IsString()
  @MaxLength(150)
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({ example: 'Buy 2 get 1 free' })
  @Transform(({ value }) => value === '' ? undefined : value)
  @IsString()
  @MaxLength(300)
  @IsOptional()
  subtitle?: string;

  @ApiProperty({ enum: [1, 2, 3, 4], example: 1 })
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2, 3, 4])
  position!: number;

  @ApiPropertyOptional({ minimum: 1, example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  sortOrder?: number;

  @ApiPropertyOptional({ enum: PromoCarouselBannerStatus, default: PromoCarouselBannerStatus.ACTIVE })
  @Transform(({ value }) => value === '' ? undefined : value)
  @IsEnum(PromoCarouselBannerStatus)
  @IsOptional()
  status?: PromoCarouselBannerStatus;

  @ApiPropertyOptional({ example: '/shop?category=makeup' })
  @Transform(({ value }) => value === '' ? undefined : value)
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  targetUrl?: string;

  @ApiPropertyOptional({ example: '2026-11-25T00:00:00.000Z' })
  @Transform(({ value }) => value === '' ? null : value)
  @IsDateString()
  @IsOptional()
  startsAt?: string | null;

  @ApiPropertyOptional({ example: '2026-12-02T00:00:00.000Z' })
  @Transform(({ value }) => value === '' ? null : value)
  @IsDateString()
  @IsOptional()
  endsAt?: string | null;
}
