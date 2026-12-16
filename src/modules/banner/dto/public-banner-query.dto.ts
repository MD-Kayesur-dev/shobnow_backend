import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { BannerType } from '../../../../prisma/generated/client';
import { BannerSortDirection } from './banner-sort-direction.enum';

export class PublicBannerQueryDto {
  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number;

  @ApiPropertyOptional({ example: 10, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit?: number;

  @ApiPropertyOptional({ enum: BannerType })
  @IsEnum(BannerType)
  @IsOptional()
  type?: BannerType;

  @ApiPropertyOptional({
    enum: BannerSortDirection,
    default: BannerSortDirection.ASC,
  })
  @IsEnum(BannerSortDirection)
  @IsOptional()
  sortDirection?: BannerSortDirection;
}
