import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { DeviceIdentityService } from './device-identity.service';

@Module({
  imports: [PrismaModule],
  providers: [DeviceIdentityService],
  exports: [DeviceIdentityService],
})
export class DeviceIdentityModule {}
