import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination-query.dto';

export class QueryErrorLogDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: 500, minimum: 100, maximum: 599 })
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(599)
  @IsOptional()
  statusCode?: number;

  @ApiPropertyOptional({ enum: ['WARN', 'ERROR'] })
  @IsIn(['WARN', 'ERROR'])
  @IsOptional()
  level?: string;

  @ApiPropertyOptional({ example: 'POST' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsString()
  @MaxLength(10)
  @IsOptional()
  method?: string;

  @ApiPropertyOptional({ example: '/api/v1/auth/login' })
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  path?: string;

  @ApiPropertyOptional({ description: 'Search message, error code, type or path' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(200)
  @IsOptional()
  search?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsDateString()
  @IsOptional()
  from?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsDateString()
  @IsOptional()
  to?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsUUID()
  @IsOptional()
  userId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Filter errors from an anonymous visitor ID' })
  @IsUUID()
  @IsOptional()
  visitorId?: string;
}
