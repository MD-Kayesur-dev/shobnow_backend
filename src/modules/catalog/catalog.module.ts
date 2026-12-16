import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { StorefrontProductsController, ProductReviewsController } from './storefront-products.controller';
import { StorefrontProductsService } from './storefront-products.service';

@Module({
  imports: [PrismaModule],
  controllers: [CatalogController, StorefrontProductsController, ProductReviewsController],
  providers: [CatalogService, StorefrontProductsService],
})
export class CatalogModule {}
