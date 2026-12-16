import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PromoCarouselBannersService } from './promo-carousel-banners.service';

@ApiTags('Promotional Carousel')
@Controller('promo-carousel-banners')
export class PromoCarouselBannersController {
  constructor(private readonly service: PromoCarouselBannersService) {}

  @Get()
  @ApiOperation({ summary: 'Get active, scheduled promotional carousel banners in display order' })
  @ApiResponse({ status: 200, description: 'Promotional carousel banners retrieved successfully' })
  findPublic() {
    return this.service.findPublic();
  }
}
