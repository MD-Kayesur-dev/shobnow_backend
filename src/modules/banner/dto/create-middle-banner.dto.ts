import { OmitType } from '@nestjs/swagger';
import { CreateSecondaryBannerDto } from './create-secondary-banner.dto';

export class CreateMiddleBannerDto extends OmitType(
  CreateSecondaryBannerDto,
  ['position', 'sortOrder'] as const,
) {}
