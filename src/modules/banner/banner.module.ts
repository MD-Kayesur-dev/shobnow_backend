import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { StorageModule } from '../../shared/storage/storage.module';
import { AdminBannerController } from './admin-banner.controller';
import { BannerController } from './banner.controller';
import { BannerService } from './banner.service';

@Module({
  imports: [PrismaModule, StorageModule],
  controllers: [BannerController, AdminBannerController],
  providers: [BannerService],
})
export class BannerModule {}
