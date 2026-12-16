import { ApiProperty } from '@nestjs/swagger';
import { OmitType } from '@nestjs/swagger';
import { IsIn, IsInt } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateSecondaryBannerDto } from './create-secondary-banner.dto';

export class CreateTwoSlotBannerDto extends OmitType(
  CreateSecondaryBannerDto,
  ['position', 'sortOrder'] as const,
) {
  @ApiProperty({ enum: [1, 2], example: 1, description: 'Footer slot position' })
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2])
  position!: number;
}
