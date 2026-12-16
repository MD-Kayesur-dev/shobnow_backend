import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional } from 'class-validator';
import {
  BannerStatus,
  BannerType,
} from '../../../../prisma/generated/client';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { BannerSortDirection } from './banner-sort-direction.enum';

export class QueryBannerDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: BannerSortDirection,
    default: BannerSortDirection.ASC,
    description: 'Sort by sortOrder ascending or descending.',
  })
  @IsEnum(BannerSortDirection)
  @IsOptional()
  sortDirection?: BannerSortDirection;

  @ApiPropertyOptional({ enum: BannerType })
  @IsEnum(BannerType)
  @IsOptional()
  type?: BannerType;

  @ApiPropertyOptional({ enum: BannerStatus })
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsEnum(BannerStatus)
  @IsOptional()
  status?: BannerStatus;
}
