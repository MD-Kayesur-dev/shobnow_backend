import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { RedisModule } from '../../shared/redis/redis.module';
import { IpBlockController } from '../../modules/admin/ip-blocks/ip-block.controller';
import { IpBlockService } from './ip-block.service';

@Module({
  imports: [PrismaModule, RedisModule],
  controllers: [IpBlockController],
  providers: [IpBlockService],
  exports: [IpBlockService],
})
export class IpBlocksModule {}
