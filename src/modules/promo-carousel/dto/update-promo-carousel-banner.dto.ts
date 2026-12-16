import { PartialType } from '@nestjs/swagger';
import { CreatePromoCarouselBannerDto } from './create-promo-carousel-banner.dto';

export class UpdatePromoCarouselBannerDto extends PartialType(CreatePromoCarouselBannerDto) {}
