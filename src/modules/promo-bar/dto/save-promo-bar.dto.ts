import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class SavePromoBarDto {
  @ApiProperty({ example: 'Beauty Fest is Live', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  headline!: string;

  @ApiPropertyOptional({ example: 'Up to 40% OFF', maxLength: 150, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  offerText?: string | null;

  @ApiPropertyOptional({ example: 'Free Delivery over ৳1,000', maxLength: 150, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  deliveryText?: string | null;

  @ApiProperty({ example: true })
  @IsBoolean()
  isActive!: boolean;

  @ApiPropertyOptional({ example: '2026-11-25T00:00:00.000Z', nullable: true })
  @IsOptional()
  @IsDateString()
  startsAt?: string | null;

  @ApiPropertyOptional({ example: '2026-12-01T23:59:59.000Z', nullable: true })
  @IsOptional()
  @IsDateString()
  endsAt?: string | null;
}
