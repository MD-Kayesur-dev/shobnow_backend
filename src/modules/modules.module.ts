import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { AdminModule } from './admin/admin.module';
import { ActivityModule } from './activity/activity.module';
import { RealtimeModule } from '../shared/realtime/realtime.module';
import { BannerModule } from './banner/banner.module';
import { CatalogModule } from './catalog/catalog.module';
import { ProductAiModule } from './product-ai/product-ai.module';
import { WishlistModule } from './wishlist/wishlist.module';
import { OrdersModule } from './orders/orders.module';
import { PromoBarModule } from './promo-bar/promo-bar.module';
import { NewsletterModule } from './newsletter/newsletter.module';
import { CouponsModule } from './coupons/coupons.module';
import { SupportModule } from './support/support.module';
import { PromoCarouselModule } from './promo-carousel/promo-carousel.module';

@Module({
  imports: [AuthModule, AdminModule, ActivityModule, RealtimeModule, BannerModule, PromoCarouselModule, CatalogModule, ProductAiModule, WishlistModule, OrdersModule, PromoBarModule, NewsletterModule, CouponsModule, SupportModule],
})
export class ModulesModule {}
