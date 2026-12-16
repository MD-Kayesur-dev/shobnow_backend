import { Module } from '@nestjs/common';
import { AuthModule } from '../../modules/auth/auth.module';
import { IpBlocksModule } from '../../common/ip-blocks/ip-blocks.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { ProductAiModule } from '../../modules/product-ai/product-ai.module';
import { RealtimeGateway } from './realtime.gateway';

@Module({
  imports: [AuthModule, IpBlocksModule, PrismaModule, RedisModule, ProductAiModule],
  providers: [RealtimeGateway],
  exports: [RealtimeGateway],
})
export class RealtimeModule {}
