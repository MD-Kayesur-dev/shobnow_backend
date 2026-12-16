import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { EmailService } from '../mail/email-service';
import { NOTIFICATIONS_QUEUE } from './notification.constants';
import { NotificationProcessor } from './notification.processor';
import { NotificationService } from './notification.service';

@Module({
  imports: [
    PrismaModule,
    BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
  ],
  providers: [EmailService, NotificationProcessor, NotificationService],
  exports: [NotificationService],
})
export class NotificationsModule {}
