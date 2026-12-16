import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { ProductImageRole } from '../../../../../prisma/generated/client';

export class UploadProductMediaDto {
  @ApiPropertyOptional({ example: 'c87a90b3-9010-4fe9-aac2-c993e9d9cc6b' })
  @IsUUID()
  @IsOptional()
  variantId?: string;

  @ApiPropertyOptional({
    enum: ProductImageRole,
    example: ProductImageRole.FRONT,
  })
  @IsEnum(ProductImageRole)
  @IsOptional()
  imageRole?: ProductImageRole;

  @ApiPropertyOptional({ example: 'Front view of the serum bottle' })
  @IsString()
  @IsOptional()
  @MaxLength(255)
  altText?: string;

  @ApiPropertyOptional({ default: false })
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  @IsOptional()
  isPrimary?: boolean;

  @ApiPropertyOptional({
    minimum: 0,
    description:
      'Unique order within this product; if omitted, the next order is assigned automatically',
  })
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined
      ? undefined
      : Number(value),
  )
  @IsInt()
  @Min(0)
  @IsOptional()
  sortOrder?: number;
}
