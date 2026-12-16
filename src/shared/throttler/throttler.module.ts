import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { RATE_LIMIT } from '../../common/constants/rate-limit.constant';
import { BlockedIpGuard } from '../../common/guards/blocked-ip.guard';
import { CustomThrottlerGuard } from '../../common/guards/throttler.guard';
import { IpBlocksModule } from '../../common/ip-blocks/ip-blocks.module';

@Module({
  imports: [
    IpBlocksModule,
    ThrottlerModule.forRoot([
      {
        name: RATE_LIMIT.GLOBAL.name,
        ttl: RATE_LIMIT.GLOBAL.ttl,
        limit: RATE_LIMIT.GLOBAL.limit,
      },
    ]),
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: BlockedIpGuard,
    },
    {
      provide: APP_GUARD,
      useClass: CustomThrottlerGuard,
    },
  ],
})
export class ThrottlerConfigModule {}
