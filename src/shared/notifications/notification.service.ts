import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import {
  NOTIFICATIONS_QUEUE,
  OTP_EMAIL_JOB,
  OtpEmailJobData,
} from './notification.constants';
import { encryptOtpForDelivery } from './otp-delivery-crypto.util';

@Injectable()
export class NotificationService {
  constructor(
    @InjectQueue(NOTIFICATIONS_QUEUE)
    private readonly notificationQueue: Queue<OtpEmailJobData>,
    private readonly configService: ConfigService,
  ) {}

  async queueOtpEmail(
    otpId: string,
    isResend: boolean,
    code: string,
  ): Promise<void> {
    const encrypted = encryptOtpForDelivery(
      code,
      this.configService.getOrThrow<string>('OTP_EMAIL_ENCRYPTION_KEY'),
    );
    await this.notificationQueue.add(
      OTP_EMAIL_JOB,
      {
        otpId,
        isResend,
        encryptedCode: encrypted.ciphertext,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
      },
      {
        jobId: `otp-${otpId}`,
        attempts: 5,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: true,
        removeOnFail: { age: 24 * 60 * 60, count: 500 },
      },
    );
  }
}
