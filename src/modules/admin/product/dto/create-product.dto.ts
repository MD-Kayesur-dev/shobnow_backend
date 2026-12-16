import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  ArrayMaxSize,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  ProductAuthenticityType,
  ProductCategoryType,
  ProductCondition,
  ProductStatus,
  ProductDisplayType,
  ProductType,
  ProductMediaType,
  ProductImageRole,
} from '../../../../../prisma/generated/client';

export class CreateProductMediaDto {
  @ApiProperty({
    example: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9',
    description: 'Original asset URL (image, video, or 3D model)',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  imageUrl: string;

  @ApiPropertyOptional({
    example: 'c87a90b3-9010-4fe9-aac2-c993e9d9cc6b',
    description: 'Optional variant UUID this media belongs to',
  })
  @IsUUID()
  @IsOptional()
  variantId?: string;

  @ApiPropertyOptional({
    enum: ProductMediaType,
    default: ProductMediaType.IMAGE,
    description: 'Asset type: image, video, 3D model, or an AI try-on asset',
  })
  @IsEnum(ProductMediaType)
  @IsOptional()
  mediaType?: ProductMediaType;

  @ApiPropertyOptional({
    example: 'https://cdn.example.com/products/item-thumb.webp',
    description: 'Optional optimized thumbnail URL',
  })
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  thumbnailUrl?: string;

  @ApiPropertyOptional({
    enum: ProductImageRole,
    example: ProductImageRole.FRONT,
    description:
      'Gallery role, including jewelry worn and scale reference views',
  })
  @IsEnum(ProductImageRole)
  @IsOptional()
  imageRole?: ProductImageRole;

  @ApiPropertyOptional({
    example: 'Front view of Smartphone',
    description: 'Alternative text for accessibility and SEO',
  })
  @IsString()
  @IsOptional()
  @MaxLength(255)
  altText?: string;

  @ApiPropertyOptional({
    example: true,
    default: false,
    description: 'Whether this is the primary thumbnail image',
  })
  @IsBoolean()
  @IsOptional()
  isPrimary?: boolean;

  @ApiPropertyOptional({
    example: 0,
    default: 0,
    description: 'Sort order priority in the gallery',
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  sortOrder?: number;
}

export class CreateProductAttributeDto {
  @ApiProperty({
    example: 'Color',
    description: 'Attribute name (e.g. Material, Battery, Skin Type)',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({
    example: 'Midnight Black',
    description: 'Attribute specification value',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  value: string;

  @ApiPropertyOptional({
    example: 0,
    default: 0,
    description: 'Display order priority',
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  sortOrder?: number;
}

export class ProductFaqItemDto {
  @ApiProperty({ example: 'How should I use this product?' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  question: string;

  @ApiProperty({ example: 'Apply a small amount to clean, dry skin.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(3000)
  answer: string;
}

export class CreateProductVariantDto {
  @ApiProperty({
    example: '30ml',
    description: 'Variant name or combination (e.g. 30ml, Gold, Size 7)',
    maxLength: 150,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  variantName: string;

  @ApiProperty({
    example: 'SERUM-30ML',
    description: 'Unique SKU for this variant',
    maxLength: 100,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  sku: string;

  @ApiPropertyOptional({
    example: 'Gold',
    description: 'Variant color',
    maxLength: 50,
  })
  @IsString()
  @IsOptional()
  @MaxLength(50)
  color?: string;

  @ApiPropertyOptional({ example: 'Size 7', maxLength: 50 })
  @IsString()
  @IsOptional()
  @MaxLength(50)
  size?: string;

  @ApiPropertyOptional({ example: 25, description: 'Weight of this variant' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @IsOptional()
  weight?: number;

  @ApiPropertyOptional({ example: 30, description: 'Liquid volume' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @IsOptional()
  volume?: number;

  @ApiPropertyOptional({
    example: 'ml',
    description: 'Measurement unit (ml, g, pcs)',
    maxLength: 20,
  })
  @IsString()
  @IsOptional()
  @MaxLength(20)
  unit?: string;

  @ApiProperty({
    example: 1199.99,
    description: 'Selling price of this variant',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @IsNotEmpty()
  sellingPrice: number;

  @ApiPropertyOptional({
    example: 950.0,
    description: 'Purchase price for profit calculation',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @IsOptional()
  purchasePrice?: number;

  @ApiPropertyOptional({
    example: 25,
    default: 0,
    description: 'Stock quantity for this variant',
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  stockQuantity?: number;

  @ApiPropertyOptional({
    example: true,
    default: false,
    description: 'Whether this is the default pre-selected variant',
  })
  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;

  @ApiPropertyOptional({
    example: true,
    default: true,
    description: 'Active status of the variant',
  })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class CreateProductDto {
  @ApiPropertyOptional({ type: [ProductFaqItemDto], description: 'Product-specific questions and answers for the storefront FAQ tab' })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ProductFaqItemDto)
  @IsOptional()
  faq?: ProductFaqItemDto[];

  @ApiProperty({
    example: 'iPhone 15 Pro Max',
    description: 'Name of the product (slug is auto-generated from this)',
    maxLength: 200,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional({
    example: 'Titanium design, A17 Pro chip, 48MP camera system',
    description: 'Short summary for product cards and previews',
  })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  shortDescription?: string;

  @ApiPropertyOptional({
    example: '<p>Detailed long description with full technical features...</p>',
    description: 'Detailed description (HTML or rich text)',
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({
    enum: ProductType,
    default: ProductType.SIMPLE,
    description: 'SIMPLE (standard item) or VARIABLE (has size/color variants)',
  })
  @IsEnum(ProductType)
  @IsOptional()
  productType?: ProductType;

  @ApiPropertyOptional({
    enum: ProductCategoryType,
    example: ProductCategoryType.COSMETICS,
    description: 'Store merchandise category: JEWELRY or COSMETICS',
  })
  @IsEnum(ProductCategoryType)
  @IsOptional()
  productCategory?: ProductCategoryType;

  @ApiPropertyOptional({
    enum: ProductCondition,
    example: ProductCondition.NEW,
  })
  @IsEnum(ProductCondition)
  @IsOptional()
  condition?: ProductCondition;

  @ApiPropertyOptional({
    enum: ProductAuthenticityType,
    example: ProductAuthenticityType.ORIGINAL,
  })
  @IsEnum(ProductAuthenticityType)
  @IsOptional()
  authenticityType?: ProductAuthenticityType;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'Whether the product authenticity was checked and confirmed',
  })
  @IsBoolean()
  @IsOptional()
  authenticityVerified?: boolean;

  @ApiPropertyOptional({ example: 'Bangladesh', maxLength: 100 })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  countryOfOrigin?: string;

  @ApiPropertyOptional({ example: 'Example Cosmetics Ltd.', maxLength: 200 })
  @IsString()
  @IsOptional()
  @MaxLength(200)
  manufacturer?: string;

  @ApiPropertyOptional({ example: 'Shop Now Official Store', maxLength: 150 })
  @IsString()
  @IsOptional()
  @MaxLength(150)
  sellerName?: string;

  @ApiPropertyOptional({
    enum: ProductStatus,
    default: ProductStatus.DRAFT,
    description: 'Product publishing status',
  })
  @IsEnum(ProductStatus)
  @IsOptional()
  status?: ProductStatus;

  @ApiPropertyOptional({
    enum: ProductDisplayType,
    default: ProductDisplayType.NORMAL,
    description:
      'Storefront merchandising category: NORMAL, FEATURED, or NEW_ARRIVAL',
  })
  @IsEnum(ProductDisplayType)
  @IsOptional()
  displayType?: ProductDisplayType;

  // Pricing & Inventory
  @ApiProperty({
    example: 1299.99,
    description: 'Regular selling price',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @IsNotEmpty()
  price: number;

  @ApiPropertyOptional({
    example: 1199.99,
    description: 'Discounted sale price (if on promotion)',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @IsOptional()
  salePrice?: number;

  @ApiPropertyOptional({
    example: 50,
    default: 0,
    description: 'Total stock quantity in inventory',
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  stock?: number;

  @ApiPropertyOptional({
    example: 'IPH-15PM-256-BLK',
    description: 'Stock Keeping Unit (Unique SKU code)',
  })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  sku?: string;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'Highlight product on homepage / featured section',
  })
  @IsBoolean()
  @IsOptional()
  isFeatured?: boolean;

  @ApiPropertyOptional({
    example: true,
    default: true,
    description: 'Visibility status of the product',
  })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  // Relationships
  @ApiPropertyOptional({
    example: 'd2ea8cec-8687-4759-8bab-cf7145edd7f0',
    description: 'Category UUID the product belongs to',
  })
  @IsUUID()
  @IsOptional()
  categoryId?: string;

  @ApiPropertyOptional({
    example: 'e3fa8cec-8687-4759-8bab-cf7145edd7f1',
    description: 'SubCategory UUID the product belongs to',
  })
  @IsUUID()
  @IsOptional()
  subCategoryId?: string;

  @ApiPropertyOptional({
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    description: 'Brand UUID the product belongs to',
  })
  @IsUUID()
  @IsOptional()
  brandId?: string;

  // Shipping & Tax
  @ApiPropertyOptional({
    example: true,
    default: true,
    description: 'Whether physical shipping is required',
  })
  @IsBoolean()
  @IsOptional()
  shippingRequired?: boolean;

  @ApiPropertyOptional({
    example: true,
    default: true,
    description: 'Whether tax applies to this product',
  })
  @IsBoolean()
  @IsOptional()
  taxable?: boolean;

  // Related records (SEO metadata, media, attributes, variants, options, and
  // AI metadata) have their own endpoints and are not nested in product create.
}
