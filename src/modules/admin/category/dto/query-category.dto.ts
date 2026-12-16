import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination-query.dto';
import { toOptionalBoolean } from '../../../../common/helpers/boolean-transform.helper';

export class QueryCategoryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    example: 'electronics',
    description: 'Search categories by name (case-insensitive partial match)',
  })
  @IsString()
  @IsOptional()
  @MaxLength(150)
  search?: string;

  @ApiPropertyOptional({
    example: true,
    description:
      'Filter by active status. Omit to return both active and inactive categories.',
  })
  @Transform(({ value }) => toOptionalBoolean(value))
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
