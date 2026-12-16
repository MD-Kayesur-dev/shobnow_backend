import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination-query.dto';
import { toOptionalBoolean } from '../../../../common/helpers/boolean-transform.helper';
import { BrandVerificationStatus } from '../../../../../prisma/generated/client';

export class QueryBrandDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    example: 'apple',
    description: 'Search brands by name (case-insensitive partial match)',
  })
  @IsString()
  @IsOptional()
  @MaxLength(150)
  search?: string;

  @ApiPropertyOptional({
    example: true,
    description:
      'Filter by active status. Omit to return both active and inactive brands.',
  })
  @Transform(({ value }) => toOptionalBoolean(value))
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({
    enum: BrandVerificationStatus,
    description: 'Filter brands by verification status',
  })
  @IsEnum(BrandVerificationStatus)
  @IsOptional()
  verificationStatus?: BrandVerificationStatus;
}
