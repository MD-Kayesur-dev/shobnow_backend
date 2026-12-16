import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreatePageViewDto {
  @ApiProperty({
    example: '/products/coffee-maker',
    description: 'Same-origin relative page path without query parameters',
  })
  @IsString()
  @Matches(/^\/[^?#]*$/)
  @MaxLength(1000)
  pagePath: string;

  @ApiPropertyOptional({
    example: 'Viewed the Hydrating Serum product page',
    description: 'Optional human-readable activity description',
    maxLength: 500,
  })
  @IsString()
  @MaxLength(500)
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsUUID()
  @IsOptional()
  visitorId?: string;
}
