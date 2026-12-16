import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminPromoBarController, PublicPromoBarController } from './promo-bar.controller';
import { PromoBarService } from './promo-bar.service';

@Module({
  imports: [PrismaModule],
  controllers: [PublicPromoBarController, AdminPromoBarController],
  providers: [PromoBarService],
})
export class PromoBarModule {}
