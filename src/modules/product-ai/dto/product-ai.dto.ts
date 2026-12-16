import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  CompatibilityLevel,
  CosmeticTexture,
  EvidenceStatus,
  JewelryCategory,
  JewelryMaterialType,
  ProductCategoryType,
} from '../../../../prisma/generated/client';

export class CosmeticIngredientInput {
  @ApiProperty({ example: 'Niacinamide' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  name: string;

  @ApiPropertyOptional({ example: 'Niacinamide' })
  @IsOptional()
  @IsString()
  @MaxLength(220)
  inciName?: string;

  @ApiPropertyOptional({ example: 'skin-conditioning agent' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  ingredientRole?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isKeyIngredient?: boolean;

  @ApiPropertyOptional({ example: '2.0000' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  concentration?: number;

  @ApiPropertyOptional({
    enum: EvidenceStatus,
    default: EvidenceStatus.PENDING,
  })
  @IsOptional()
  @IsEnum(EvidenceStatus)
  evidenceStatus?: EvidenceStatus;
}

export class ProductCompatibilityInput {
  @ApiProperty({ example: 'sensitive' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({ enum: CompatibilityLevel })
  @IsOptional()
  @IsEnum(CompatibilityLevel)
  level?: CompatibilityLevel;

  @ApiPropertyOptional({
    enum: EvidenceStatus,
    default: EvidenceStatus.PENDING,
  })
  @IsOptional()
  @IsEnum(EvidenceStatus)
  evidenceStatus?: EvidenceStatus;
}

export class ProductContraindicationInput {
  @ApiProperty({ example: 'fragrance sensitivity' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  condition: string;

  @ApiProperty({ example: 'Review the full ingredient list before use.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  note: string;
}

export class UpsertCosmeticDetailDto {
  @ApiPropertyOptional({ enum: CosmeticTexture })
  @IsOptional()
  @IsEnum(CosmeticTexture)
  texture?: CosmeticTexture;

  @ApiPropertyOptional({ type: [String], example: ['oily', 'sensitive'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  skinTypes?: string[];

  @ApiPropertyOptional({ type: [String], example: ['acne', 'uneven tone'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  concerns?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  benefits?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  usageInstructions?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  warnings?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(12000)
  ingredientsLabel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  fragranceFree?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  alcoholFree?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  vegan?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  crueltyFree?: boolean;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  volume?: number;

  @ApiPropertyOptional({ example: 'ml' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  volumeUnit?: string;

  @ApiPropertyOptional({ example: 24 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(600)
  shelfLifeMonths?: number;

  @ApiPropertyOptional({ type: [CosmeticIngredientInput] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CosmeticIngredientInput)
  ingredients?: CosmeticIngredientInput[];

  @ApiPropertyOptional({ type: [ProductCompatibilityInput] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ProductCompatibilityInput)
  skinCompatibility?: ProductCompatibilityInput[];

  @ApiPropertyOptional({ type: [ProductCompatibilityInput] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ProductCompatibilityInput)
  concernCompatibility?: ProductCompatibilityInput[];

  @ApiPropertyOptional({ type: [ProductContraindicationInput] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProductContraindicationInput)
  contraindications?: ProductContraindicationInput[];
}

export class JewelryMeasurementInput {
  @ApiProperty({ example: 'chain_length' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  measurementType: string;

  @ApiProperty({ example: 45 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  value: number;

  @ApiProperty({ example: 'cm' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  unit: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiPropertyOptional({
    description: 'Variant UUID; omit for product-level size',
  })
  @IsOptional()
  @IsUUID()
  variantId?: string;
}

export class JewelrySizeInput {
  @ApiProperty({ example: 'Ring size' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  label: string;

  @ApiProperty({ example: 'US 7' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  value: string;

  @ApiPropertyOptional({ example: 'US' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  region?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  variantId?: string;
}

export class JewelryMaterialInput {
  @ApiProperty({ example: 'Sterling silver' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional({ enum: JewelryMaterialType })
  @IsOptional()
  @IsEnum(JewelryMaterialType)
  type?: JewelryMaterialType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  @Max(100)
  percentage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isMainMaterial?: boolean;
}

export class GemstoneInput {
  @ApiProperty({ example: 'Cubic zirconia' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  cut?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  carat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  clarity?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isLabGrown?: boolean;
}

export class UpsertJewelryDetailDto {
  @ApiPropertyOptional({ enum: JewelryCategory })
  @IsOptional()
  @IsEnum(JewelryCategory)
  category?: JewelryCategory;

  @ApiPropertyOptional({ example: 'Sterling silver' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  metalType?: string;

  @ApiPropertyOptional({ example: '925' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  metalPurity?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  plating?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  finish?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  style?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  gender?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  occasion?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  careInstructions?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  authenticityNotes?: string;

  @ApiPropertyOptional({ type: [JewelryMeasurementInput] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => JewelryMeasurementInput)
  measurements?: JewelryMeasurementInput[];

  @ApiPropertyOptional({ type: [JewelrySizeInput] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => JewelrySizeInput)
  sizes?: JewelrySizeInput[];

  @ApiPropertyOptional({ type: [JewelryMaterialInput] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => JewelryMaterialInput)
  materials?: JewelryMaterialInput[];

  @ApiPropertyOptional({ type: [GemstoneInput] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => GemstoneInput)
  gemstones?: GemstoneInput[];
}

export class CosmeticSearchDto {
  @ApiProperty({ example: 'fragrance-free serum for oily sensitive skin' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  query: string;

  @ApiPropertyOptional({ example: ['fragrance', 'niacinamide'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  excludeIngredients?: string[];

  @ApiPropertyOptional({ example: 'oily' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  skinType?: string;

  @ApiPropertyOptional({ example: ['acne'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  concerns?: string[];

  @ApiPropertyOptional({ example: 10, default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  limit?: number;
}

export class CosmeticChatDto {
  @ApiPropertyOptional({
    example:
      'I have oily, sensitive skin and occasional acne. What serum should I consider?',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Omit to start a new conversation.',
  })
  @IsOptional()
  @IsUUID()
  sessionId?: string;

  @ApiPropertyOptional({
    description: 'Short-lived guest chat context; never persisted by the server.',
    type: 'array',
    maxItems: 8,
    items: { type: 'object' },
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return value; }
  })
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => CosmeticChatHistoryTurnDto)
  history?: CosmeticChatHistoryTurnDto[];

  @ApiPropertyOptional({
    example: 28,
    minimum: 13,
    maximum: 120,
    description:
      'Only used if the customer chooses to provide it; never inferred from the photo.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(13)
  @Max(120)
  age?: number;

  @ApiPropertyOptional({ example: 'oily' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  skinType?: string;

  @ApiPropertyOptional({
    example: true,
    description:
      'Required when uploading a photo. Photo is sent to the configured AI provider for this request and is not stored by this backend.',
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  photoConsent?: boolean;
}

export class CosmeticChatHistoryTurnDto {
  @ApiProperty({ enum: ['user', 'assistant'] })
  @IsIn(['user', 'assistant'])
  role: 'user' | 'assistant';

  @ApiProperty({ maxLength: 1000 })
  @IsString()
  @MaxLength(1000)
  text: string;
}

export enum TryOnOutfitMode {
  PRESERVE_OUTFIT = 'PRESERVE_OUTFIT',
  STYLE_OUTFIT = 'STYLE_OUTFIT',
}

export class TryOnRequestDto {
  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiPropertyOptional({ description: 'Exact active product variant selected by the customer.' })
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiProperty({
    example: true,
    description: 'Explicit consent to process this photo for jewelry try-on.',
  })
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  consent: boolean;

  @ApiPropertyOptional({
    enum: TryOnOutfitMode,
    default: TryOnOutfitMode.PRESERVE_OUTFIT,
    description:
      'Keep the uploaded outfit or generate a more polished outfit while preserving the same person and face.',
  })
  @IsOptional()
  @IsEnum(TryOnOutfitMode)
  outfitMode?: TryOnOutfitMode;

  @ApiPropertyOptional({
    example: true,
    deprecated: true,
    description:
      'Deprecated; the try-on always attempts to preserve the uploaded face and identity.',
  })
  @Transform(({ value }) => value === true || value === 'true')
  @IsOptional()
  @IsBoolean()
  includeFace?: boolean;
}

export class SaveLookDto {
  @ApiProperty()
  @IsUUID()
  generatedImageId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdateSavedLookFavoriteDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  isFavorite: boolean;
}

export class SavedLooksQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class StorefrontProductsQueryDto {
  @ApiPropertyOptional({ enum: ProductCategoryType })
  @IsOptional()
  @IsEnum(ProductCategoryType)
  category?: ProductCategoryType;

  @ApiPropertyOptional({ example: 'gold ring' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
