import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { CouponsController, AdminCouponsController } from './coupons.controller';
import { CouponsService } from './coupons.service';

@Module({ imports: [PrismaModule], controllers: [CouponsController, AdminCouponsController], providers: [CouponsService], exports: [CouponsService] })
export class CouponsModule {}
