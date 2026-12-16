import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerConfigModule } from './shared/throttler/throttler.module';
import { ModulesModule } from './modules/modules.module';
import { validate } from './config/env.validation';
import {
  appConfig,
  databaseConfig,
  redisConfig,
  adminConfig,
  jwtConfig,
  mailConfig,
  storageConfig,
} from './config';
import { RedisModule } from './shared/redis/redis.module';
import { StorageModule } from './shared/storage/storage.module';
import { BullModule } from '@nestjs/bullmq';
import { DeviceIdentityModule } from './common/device-identity/device-identity.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate,
      load: [
        appConfig,
        databaseConfig,
        redisConfig,
        adminConfig,
        jwtConfig,
        mailConfig,
        storageConfig,
      ],
    }),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const host = configService.getOrThrow<string>('redis.host');
        const port = configService.getOrThrow<number>('redis.port');
        const username = configService.get<string>('redis.username');
        const password = configService.get<string>('redis.password');
        const tls = configService.get<Record<string, unknown>>('redis.tls');
        return {
          connection: {
            host,
            port,
            ...(username ? { username } : {}),
            ...(password ? { password } : {}),
            ...(tls ? { tls } : {}),
          },
          prefix: 'shobnow',
        };
      },
    }),
    EventEmitterModule.forRoot(),
    ThrottlerConfigModule,
    PrismaModule,
    RedisModule,
    DeviceIdentityModule,
    StorageModule,
    ModulesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
