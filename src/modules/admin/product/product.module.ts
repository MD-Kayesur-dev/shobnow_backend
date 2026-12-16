import { Module } from '@nestjs/common';
import {
  ProductController,
  ProductMediaRecordsController,
} from './product.controller';
import { ProductService } from './product.service';
import { PrismaModule } from '../../../prisma/prisma.module';
import { ProductRelationsService } from './product-relations.service';
import {
  ProductAttributeRecordsController,
  ProductAttributesController,
  ProductMetadataController,
  ProductMetadataRecordsController,
  ProductVariantRecordsController,
  ProductVariantsController,
} from './product-relations.controller';

@Module({
  imports: [PrismaModule],
  controllers: [
    ProductController,
    ProductMediaRecordsController,
    ProductVariantsController,
    ProductVariantRecordsController,
    ProductAttributesController,
    ProductAttributeRecordsController,
    ProductMetadataController,
    ProductMetadataRecordsController,
  ],
  providers: [ProductService, ProductRelationsService],
  exports: [ProductService, ProductRelationsService],
})
export class ProductModule {}
