import { OmitType } from '@nestjs/swagger';
import { CreateBannerDto } from './create-banner.dto';

export class CreateSecondaryBannerDto extends OmitType(CreateBannerDto, [
  'startsAt',
  'endsAt',
] as const) {}
