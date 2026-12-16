import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { StorageModule } from '../../shared/storage/storage.module';
import { AdminPromoCarouselBannersController } from './admin-promo-carousel-banners.controller';
import { PromoCarouselBannersController } from './promo-carousel-banners.controller';
import { PromoCarouselBannersService } from './promo-carousel-banners.service';

@Module({
  imports: [PrismaModule, StorageModule],
  controllers: [PromoCarouselBannersController, AdminPromoCarouselBannersController],
  providers: [PromoCarouselBannersService],
})
export class PromoCarouselModule {}
