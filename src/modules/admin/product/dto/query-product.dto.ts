import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import {
  ProductAuthenticityType,
  ProductCategoryType,
  ProductCondition,
  ProductDisplayType,
  ProductStatus,
} from '../../../../../prisma/generated/client';

export class QueryProductDto {
  @ApiPropertyOptional({
    example: 1,
    default: 1,
    description: 'Page number for pagination',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number = 1;

  @ApiPropertyOptional({
    example: 10,
    default: 10,
    description: 'Number of items per page (Max: 100)',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit?: number = 10;

  @ApiPropertyOptional({
    example: 'iphone',
    description: 'Search keyword across name, description, and SKU',
  })
  @IsString()
  @IsOptional()
  search?: string;

  @ApiPropertyOptional({
    example: 'd2ea8cec-8687-4759-8bab-cf7145edd7f0',
    description: 'Filter products by Category UUID',
  })
  @IsUUID()
  @IsOptional()
  categoryId?: string;

  @ApiPropertyOptional({
    example: 'e3fa8cec-8687-4759-8bab-cf7145edd7f1',
    description: 'Filter products by SubCategory UUID',
  })
  @IsUUID()
  @IsOptional()
  subCategoryId?: string;

  @ApiPropertyOptional({
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    description: 'Filter products by Brand UUID',
  })
  @IsUUID()
  @IsOptional()
  brandId?: string;

  @ApiPropertyOptional({ enum: ProductCategoryType })
  @IsEnum(ProductCategoryType)
  @IsOptional()
  productCategory?: ProductCategoryType;

  @ApiPropertyOptional({ enum: ProductCondition })
  @IsEnum(ProductCondition)
  @IsOptional()
  condition?: ProductCondition;

  @ApiPropertyOptional({ enum: ProductAuthenticityType })
  @IsEnum(ProductAuthenticityType)
  @IsOptional()
  authenticityType?: ProductAuthenticityType;

  @ApiPropertyOptional({
    example: 100,
    description: 'Minimum price filter',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsOptional()
  minPrice?: number;

  @ApiPropertyOptional({
    example: 2000,
    description: 'Maximum price filter',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsOptional()
  maxPrice?: number;

  @ApiPropertyOptional({
    example: true,
    description: 'Filter only featured products',
  })
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  isFeatured?: boolean;

  @ApiPropertyOptional({
    enum: ProductDisplayType,
    description: 'Filter by storefront merchandising category',
  })
  @IsEnum(ProductDisplayType)
  @IsOptional()
  displayType?: ProductDisplayType;

  @ApiPropertyOptional({
    example: 'createdAt',
    default: 'createdAt',
    description: 'Field to sort by (createdAt, price, name, stock)',
  })
  @IsIn(['createdAt', 'price', 'name', 'stock'])
  @IsOptional()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional({
    example: 'desc',
    default: 'desc',
    description: 'Sorting direction (asc or desc)',
  })
  @IsIn(['asc', 'desc'])
  @IsOptional()
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class AdminQueryProductDto extends QueryProductDto {
  @ApiPropertyOptional({
    enum: ['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'],
    description: 'Inventory bucket: in stock (>5), low stock (1–5), or out of stock (0 or less)',
  })
  @IsIn(['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'])
  @IsOptional()
  inventoryStatus?: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

  @ApiPropertyOptional({
    example: true,
    description: 'Filter by active/inactive status (Admin only)',
  })
  @Transform(
    ({ value }) =>
      value === 'true' ||
      value === true ||
      (value === 'false' || value === false ? false : undefined),
  )
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({
    enum: ProductStatus,
    description:
      'Filter by publishing status: DRAFT, ACTIVE, INACTIVE, ARCHIVED (Admin only)',
  })
  @IsEnum(ProductStatus)
  @IsOptional()
  status?: ProductStatus;
}
