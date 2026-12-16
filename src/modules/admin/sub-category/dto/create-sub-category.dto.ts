import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateSubCategoryDto {
  @ApiProperty({
    example: 'Smartphones',
    description: 'Unique sub-category name (slug is auto-generated from this)',
    maxLength: 150,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @ApiProperty({
    example: 'd2ea8cec-8687-4759-8bab-cf7145edd7f0',
    description: 'Parent Category UUID',
  })
  @IsUUID()
  @IsNotEmpty()
  categoryId: string;

  @ApiPropertyOptional({
    example: true,
    default: true,
    description: 'Whether the sub-category is active',
  })
  @Transform(({ value, obj, key }) => {
    // Multipart fields are strings. Preserve the raw value because implicit
    // Boolean conversion would otherwise turn the string "false" into true.
    const rawValue = obj && key in obj ? obj[key] : value;
    if (rawValue === undefined || rawValue === null || rawValue === '') {
      return undefined;
    }
    if (rawValue === true || rawValue === 'true' || rawValue === '1') {
      return true;
    }
    if (rawValue === false || rawValue === 'false' || rawValue === '0') {
      return false;
    }
    return rawValue;
  })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({
    example: 1,
    description:
      'Unique display order within the parent category. If omitted, the next serial number is assigned automatically.',
  })
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    return value;
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  sortOrder?: number;
}
