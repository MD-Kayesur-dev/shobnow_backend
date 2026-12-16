import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({
    example: 'Electronics',
    description: 'Name of the category (slug is auto-generated from this)',
    maxLength: 150,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @ApiPropertyOptional({
    example: true,
    default: true,
    description: 'Whether the category is active and visible',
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
      'Unique display order. If omitted, the next serial number is assigned automatically.',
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
