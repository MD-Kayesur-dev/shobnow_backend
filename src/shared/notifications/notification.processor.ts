import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../mail/email-service';
import { getOtpEmailContent } from '../mail/templates/otp-email.template';
import {
  NOTIFICATIONS_QUEUE,
  OTP_EMAIL_JOB,
  OtpEmailJobData,
} from './notification.constants';
import { decryptOtpForDelivery } from './otp-delivery-crypto.util';

@Injectable()
@Processor(NOTIFICATIONS_QUEUE, { concurrency: 5 })
export class NotificationProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
  ) {
    super();
  }

  async process(job: Job<OtpEmailJobData>): Promise<void> {
    if (job.name !== OTP_EMAIL_JOB) {
      throw new Error(`Unsupported notification job: ${job.name}`);
    }

    const otp = await this.prisma.oTP.findUnique({
      where: { id: job.data.otpId },
      include: { user: true },
    });

    // A delayed or retried job must not send an expired, used, or superseded OTP.
    const recipient = otp?.targetEmail || otp?.user.email;
    if (!otp || otp.isUsed || otp.expiresAt <= new Date() || !recipient) {
      this.logger.warn(`Skipping stale OTP email job ${job.id}`);
      return;
    }

    const otpCode = decryptOtpForDelivery(
      {
        ciphertext: job.data.encryptedCode,
        iv: job.data.iv,
        authTag: job.data.authTag,
      },
      this.configService.getOrThrow<string>('OTP_EMAIL_ENCRYPTION_KEY'),
    );
    const content = getOtpEmailContent(
      otpCode,
      otp.type,
      job.data.isResend,
    );

    const sent = await this.emailService.sendEmail(
      recipient,
      content.subject,
      content.html,
      content.text,
    );

    if (!sent) {
      throw new Error(`Failed to send OTP email for job ${job.id}`);
    }
  }
}
