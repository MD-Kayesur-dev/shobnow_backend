import { OmitType } from '@nestjs/swagger';
import { UpdateBannerDto } from './update-banner.dto';

export class UpdateSecondaryBannerDto extends OmitType(UpdateBannerDto, [
  'startsAt',
  'endsAt',
] as const) {}
