import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { OrdersController, AdminOrdersController, PublicShippingController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [PrismaModule],
  controllers: [OrdersController, AdminOrdersController, PublicShippingController],
  providers: [OrdersService],
})
export class OrdersModule {}
