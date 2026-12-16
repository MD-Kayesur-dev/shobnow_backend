import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { JewelryCategory, ProductCategoryType } from '../../../prisma/generated/client';

export class StorefrontProductQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit = 12;
  @IsOptional() @IsString() @MaxLength(150) search?: string;
  @IsOptional() @IsString() @MaxLength(220) category?: string;
  @IsOptional() @IsString() @MaxLength(220) subcategory?: string;
  @IsOptional() @IsString() @MaxLength(220) brand?: string;
  @IsOptional() @Type(() => Number) @Min(0) minPrice?: number;
  @IsOptional() @Type(() => Number) @Min(0) maxPrice?: number;
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean() inStock?: boolean;
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean() onSale?: boolean;
  @IsOptional() @IsEnum(ProductCategoryType) productCategory?: ProductCategoryType;
  @IsOptional() @IsEnum(JewelryCategory) jewelryCategory?: JewelryCategory;
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean() tryOnEligible?: boolean;
  @IsOptional() @IsString() @MaxLength(2000) productIds?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(5) minRating?: number;
  @IsOptional() @IsString() @MaxLength(30) sort?: string;
}

export class CreateProductReviewDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(5) rating: number;
  @IsOptional() @IsString() @MaxLength(120) title?: string;
  @IsString() @MaxLength(2000) comment: string;
}

export class ProductReviewsQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit = 10;
}
