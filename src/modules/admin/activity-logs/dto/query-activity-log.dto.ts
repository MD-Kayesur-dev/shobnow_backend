import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination-query.dto';

export class QueryActivityLogDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Filter by request ID' })
  @IsUUID()
  @IsOptional()
  requestId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsUUID()
  @IsOptional()
  userId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Filter by resource ID, including retained account-deletion audits',
  })
  @IsUUID()
  @IsOptional()
  resourceId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Server-issued browser device identity' })
  @IsUUID()
  @IsOptional()
  deviceId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsUUID()
  @IsOptional()
  visitorId?: string;

  @ApiPropertyOptional({ example: 'AUTH' })
  @IsString()
  @MaxLength(40)
  @IsOptional()
  category?: string;

  @ApiPropertyOptional({ example: 'USER_LOGIN' })
  @IsString()
  @MaxLength(100)
  @IsOptional()
  action?: string;

  @ApiPropertyOptional({ example: 'POST' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsString()
  @MaxLength(10)
  @IsOptional()
  method?: string;

  @ApiPropertyOptional({ example: 200, minimum: 100, maximum: 599 })
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(599)
  @IsOptional()
  statusCode?: number;

  @ApiPropertyOptional({ example: '/admin/products' })
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  path?: string;

  @ApiPropertyOptional({ example: '192.0.2.10' })
  @IsString()
  @MaxLength(64)
  @IsOptional()
  ipAddress?: string;

  @ApiPropertyOptional({ description: 'Search action, resource, path or description' })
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
}
