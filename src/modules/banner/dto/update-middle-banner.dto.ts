import { OmitType } from '@nestjs/swagger';
import { UpdateSecondaryBannerDto } from './update-secondary-banner.dto';

export class UpdateMiddleBannerDto extends OmitType(
  UpdateSecondaryBannerDto,
  ['position', 'sortOrder'] as const,
) {}
