import { Module } from '@nestjs/common';
import { BrandModule } from './brand/brand.module';
import { CategoryModule } from './category/category.module';
import { SubCategoryModule } from './sub-category/sub-category.module';
import { ProductModule } from './product/product.module';
import { ErrorLogsModule } from './error-logs/error-logs.module';
import { ActivityLogsModule } from './activity-logs/activity-logs.module';
import { IpBlocksModule } from '../../common/ip-blocks/ip-blocks.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    BrandModule,
    CategoryModule,
    SubCategoryModule,
    ProductModule,
    ErrorLogsModule,
    ActivityLogsModule,
    IpBlocksModule,
    UsersModule,
  ],
})
export class AdminModule {}
