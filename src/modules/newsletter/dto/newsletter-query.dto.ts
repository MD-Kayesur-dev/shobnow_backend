import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { NewsletterStatus } from '../../../../prisma/generated/client';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export class NewsletterQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: NewsletterStatus })
  @IsOptional()
  @IsEnum(NewsletterStatus)
  status?: NewsletterStatus;

  @ApiPropertyOptional({ example: 'customer@example.com' })
  @IsOptional()
  @IsString()
  @MaxLength(254)
  search?: string;
}
