import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination-query.dto';
import { toOptionalBoolean } from '../../../../common/helpers/boolean-transform.helper';

export class QuerySubCategoryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    example: 'd2ea8cec-8687-4759-8bab-cf7145edd7f0',
    description: 'Filter by parent category ID',
  })
  @IsUUID()
  @IsOptional()
  categoryId?: string;

  @ApiPropertyOptional({
    example: 'phone',
    description: 'Search by name (case-insensitive partial match)',
  })
  @IsString()
  @IsOptional()
  @MaxLength(150)
  search?: string;

  @ApiPropertyOptional({
    example: true,
    description:
      'Filter by active status. Omit to return both active and inactive.',
  })
  @Transform(({ value }) => toOptionalBoolean(value))
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
