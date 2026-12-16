import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional } from 'class-validator';
import { PromoCarouselBannerStatus } from '../../../../prisma/generated/client';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export class QueryPromoCarouselBannerDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PromoCarouselBannerStatus })
  @Transform(({ value }) => value === '' ? undefined : value)
  @IsEnum(PromoCarouselBannerStatus)
  @IsOptional()
  status?: PromoCarouselBannerStatus;
}
