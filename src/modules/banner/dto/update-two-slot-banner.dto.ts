import { ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional } from 'class-validator';
import { UpdateSecondaryBannerDto } from './update-secondary-banner.dto';

export class UpdateTwoSlotBannerDto extends OmitType(
  UpdateSecondaryBannerDto,
  ['position', 'sortOrder'] as const,
) {
  @ApiPropertyOptional({ enum: [1, 2], example: 1, description: 'Footer slot position' })
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2])
  @IsOptional()
  position?: number;
}
