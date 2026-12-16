import {
  ApiPropertyOptional,
  PartialType,
} from '@nestjs/swagger';
import {
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  CreateProductAttributeDto,
  CreateProductVariantDto,
} from './create-product.dto';
import { UploadProductMediaDto } from './upload-product-media.dto';

export class UpdateProductVariantDto extends PartialType(
  CreateProductVariantDto,
) {}

export class UpdateProductAttributeDto extends PartialType(
  CreateProductAttributeDto,
) {}

export class UpdateProductMediaDto extends PartialType(UploadProductMediaDto) {}

export class CreateProductMetadataDto {
  @ApiPropertyOptional({ example: 'Niacinamide Serum | Shop Now' })
  @IsString()
  @IsOptional()
  @MaxLength(200)
  metaTitle?: string;

  @ApiPropertyOptional({ example: 'Shop skincare products at Shop Now.' })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  metaDescription?: string;

  @ApiPropertyOptional({ type: [String], example: ['serum', 'skincare'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  metaKeywords?: string[];
}

export class UpdateProductMetadataDto extends PartialType(
  CreateProductMetadataDto,
) {}
