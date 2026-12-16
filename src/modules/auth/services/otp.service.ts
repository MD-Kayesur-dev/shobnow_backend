import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OtpType,
  UserRole,
  UserStatus,
} from '../../../../prisma/generated/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { ResponseHelper } from '../../../common/helpers/response.helper';
import {
  ConflictException,
  OtpInvalidException,
  ServiceUnavailableException,
  TooManyAttemptsException,
} from '../../../common/exceptions/business.exception';
import { RedisService } from '../../../shared/redis/redis.service';
import { NotificationService } from '../../../shared/notifications/notification.service';
import { SendOtpDto } from '../dto/send-otp.dto';
import { VerifyOtpDto } from '../dto/verify-otp.dto';
import { generateOtpCode, hashOtpCode, verifyOtpHash } from '../utils/otp.util';
import { durationToSeconds, generateTokens } from '../utils/token.util';
import { randomBytes, randomUUID } from 'crypto';
import { RequestWithContext } from '../../../common/interfaces/request-context.interface';

const OTP_VALIDITY_MS = 10 * 60 * 1000;
const OTP_VALIDITY_SECONDS = OTP_VALIDITY_MS / 1000;
const OTP_COOLDOWN_SECONDS = OTP_VALIDITY_SECONDS;
const LOGIN_CHALLENGE_TTL_SECONDS = OTP_VALIDITY_SECONDS + OTP_COOLDOWN_SECONDS;
const OTP_SENDS_PER_HOUR = 5;
const OTP_MAX_ATTEMPTS = 5;
const GENERIC_OTP_MESSAGE =
  'If this email belongs to an account awaiting verification, check your inbox and spam folder for a code. Codes expire 10 minutes after they are sent. If you already requested one, use the latest code; you can request another after 10 minutes.';

@Injectable()
export class OtpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {}

  async sendOtp(
    dto: SendOtpDto,
    isResend = false,
    request?: RequestWithContext,
  ) {
    const email = dto.email.trim().toLowerCase();
    // Login challenges are only issued after the password has been checked.
    if (dto.type === OtpType.LOGIN)
      return ResponseHelper.success(null, GENERIC_OTP_MESSAGE);

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && request) request.activityUserId = user.id;
    if (
      !user ||
      (dto.type === OtpType.ACCOUNT_VERIFY &&
        user.status !== UserStatus.PENDING_VERIFICATION) ||
      (dto.type === OtpType.PASSWORD_RESET &&
        user.status !== UserStatus.ACTIVE) ||
      (dto.type !== OtpType.ACCOUNT_VERIFY &&
        dto.type !== OtpType.PASSWORD_RESET)
    ) {
      return ResponseHelper.success(null, GENERIC_OTP_MESSAGE);
    }

    try {
      await this.issueOtp(user.id, dto.type, isResend);
    } catch (error) {
      // Keep public OTP request responses indistinguishable for existing and
      // unknown emails while still applying the server-side cooldown.
      if (error instanceof TooManyAttemptsException) {
        return ResponseHelper.success(null, GENERIC_OTP_MESSAGE);
      }
      throw error;
    }
    return ResponseHelper.success(null, GENERIC_OTP_MESSAGE);
  }

  async resendOtp(
    dto: { email: string; type: OtpType; challengeId?: string },
    request?: RequestWithContext,
  ) {
    if (dto.type === OtpType.LOGIN) {
      if (!dto.challengeId) throw new OtpInvalidException();
      const userId = await this.redisService.get(
        `login_otp_challenge:${dto.challengeId}`,
      );
      const user = userId
        ? await this.prisma.user.findUnique({ where: { id: userId } })
        : null;
      if (
        !user?.email ||
        user.email.toLowerCase() !== dto.email.trim().toLowerCase()
      ) {
        throw new OtpInvalidException();
      }
      if (request) request.activityUserId = user.id;
      await this.issueOtp(user.id, OtpType.LOGIN, true);
      await this.redisService.set(
        `login_otp_challenge:${dto.challengeId}`,
        user.id,
        LOGIN_CHALLENGE_TTL_SECONDS,
      );
      return ResponseHelper.success(
        { challengeId: dto.challengeId },
        'A new login verification code has been sent.',
      );
    }
    return this.sendOtp(dto, true, request);
  }

  async startLoginOtp(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, status: true },
    });
    if (!user?.email || user.status !== UserStatus.ACTIVE) {
      throw new OtpInvalidException();
    }
    const challengeId = randomBytes(32).toString('base64url');
    await this.redisService.set(
      `login_otp_challenge:${challengeId}`,
      user.id,
      LOGIN_CHALLENGE_TTL_SECONDS,
    );
    try {
      await this.issueOtp(user.id, OtpType.LOGIN, false);
    } catch (error) {
      await this.redisService.del(`login_otp_challenge:${challengeId}`);
      throw error;
    }
    return ResponseHelper.success(
      { challengeId },
      'A login verification code has been sent to your email.',
    );
  }

  async requestEmailChange(userId: string, emailValue: string) {
    const email = emailValue.trim().toLowerCase();
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { pendingEmail: email }] },
    });
    if (existing && existing.id !== userId) {
      throw new ConflictException(
        'This email is already used by another account',
      );
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new OtpInvalidException();
    if (user.email === email && user.emailVerifiedAt) {
      throw new ConflictException(
        'This email is already verified on your account',
      );
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { pendingEmail: email },
    });
    await this.issueOtp(userId, OtpType.EMAIL_CHANGE, false, email);
    return ResponseHelper.success(
      null,
      'Verification code sent to the new email',
    );
  }

  async verifyEmailChange(userId: string, emailValue: string, code: string) {
    const email = emailValue.trim().toLowerCase();
    const otp = await this.prisma.oTP.findFirst({
      where: {
        userId,
        targetEmail: email,
        type: OtpType.EMAIL_CHANGE,
        isUsed: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp) throw new OtpInvalidException();
    const attemptNumber = await this.reserveAttempt(otp.id);
    if (!this.codeMatches(otp.id, code, otp.codeHash)) {
      if (attemptNumber >= OTP_MAX_ATTEMPTS) {
        await this.prisma.oTP.updateMany({
          where: { id: otp.id, isUsed: false },
          data: { isUsed: true },
        });
      }
      throw new OtpInvalidException();
    }
    const now = new Date();
    const consumed = await this.prisma.$transaction(async (tx) => {
      const result = await tx.oTP.updateMany({
        where: {
          id: otp.id,
          isUsed: false,
          expiresAt: { gt: now },
          codeHash: otp.codeHash,
        },
        data: { isUsed: true },
      });
      if (result.count !== 1) return false;
      await tx.user.update({
        where: { id: userId },
        data: { email, pendingEmail: null, emailVerifiedAt: now },
      });
      return true;
    });
    if (!consumed) throw new OtpInvalidException();
    await this.clearAttemptState(otp.id);
    return ResponseHelper.success(null, 'Email verified and updated');
  }

  async verifyOtp(
    dto: VerifyOtpDto,
    deviceId?: string,
    request?: RequestWithContext,
  ) {
    if (dto.type === OtpType.EMAIL_CHANGE) throw new OtpInvalidException();
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new OtpInvalidException();
    if (request) request.activityUserId = user.id;
    if (dto.type === OtpType.LOGIN) {
      if (!dto.challengeId || user.status !== UserStatus.ACTIVE)
        throw new OtpInvalidException();
      const challengeUserId = await this.redisService.get(
        `login_otp_challenge:${dto.challengeId}`,
      );
      if (challengeUserId !== user.id) throw new OtpInvalidException();
    }

    const otp = await this.prisma.oTP.findFirst({
      where: {
        userId: user.id,
        type: dto.type,
        isUsed: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp) throw new OtpInvalidException();
    const attemptNumber = await this.reserveAttempt(otp.id);
    if (!this.codeMatches(otp.id, dto.code, otp.codeHash)) {
      if (attemptNumber >= OTP_MAX_ATTEMPTS) {
        await this.prisma.oTP.updateMany({
          where: { id: otp.id, isUsed: false },
          data: { isUsed: true },
        });
      }
      throw new OtpInvalidException();
    }

    const now = new Date();
    const consumed = await this.prisma.$transaction(async (tx) => {
      const result = await tx.oTP.updateMany({
        where: {
          id: otp.id,
          isUsed: false,
          expiresAt: { gt: now },
          codeHash: otp.codeHash,
        },
        data: { isUsed: true },
      });
      if (result.count !== 1) return false;
      if (dto.type === OtpType.ACCOUNT_VERIFY) {
        await tx.user.update({
          where: { id: user.id },
          data: { status: UserStatus.ACTIVE, emailVerifiedAt: now },
        });
      } else if (dto.type === OtpType.LOGIN) {
        await tx.user.update({
          where: { id: user.id },
          data: { lastLoginAt: now },
        });
      }
      return true;
    });
    if (!consumed) throw new OtpInvalidException();
    await this.clearAttemptState(otp.id);
    if (dto.type === OtpType.LOGIN && dto.challengeId) {
      await this.redisService.del(`login_otp_challenge:${dto.challengeId}`);
    }

    if (dto.type === OtpType.PASSWORD_RESET) {
      const resetId = randomBytes(32).toString('base64url');
      await this.redisService.set(
        `password_reset:${resetId}`,
        user.id,
        15 * 60,
      );
      const resetToken = this.jwtService.sign(
        { sub: user.id, purpose: 'reset-password', jti: resetId },
        { expiresIn: '15m' },
      );
      return ResponseHelper.success(
        { resetToken },
        'OTP verified. Proceed to reset password.',
      );
    }

    if (dto.type === OtpType.ACCOUNT_VERIFY || dto.type === OtpType.LOGIN) {
      if (deviceId) {
        await this.prisma.userDevice.upsert({
          where: { userId_deviceId: { userId: user.id, deviceId } },
          create: { userId: user.id, deviceId, lastLinkedAt: now },
          update: { lastLinkedAt: now },
        });
      }
      return this.createLoginResponse(user);
    }

    return ResponseHelper.success(null, 'OTP verified successfully');
  }

  private async issueOtp(
    userId: string,
    type: OtpType,
    isResend: boolean,
    targetEmail?: string,
  ): Promise<void> {
    const cooldownKey = `otp_cooldown:${userId}:${type}`;
    const allowed = await this.redisService.setIfAbsent(
      cooldownKey,
      '1',
      OTP_COOLDOWN_SECONDS,
    );
    if (!allowed) throw new TooManyAttemptsException(1);

    const hourKey = `otp_sends:${userId}:${type}:${Math.floor(Date.now() / 3_600_000)}`;
    const sends = await this.redisService.incrementWithExpiry(hourKey, 3600);
    if (sends > OTP_SENDS_PER_HOUR) throw new TooManyAttemptsException(60);

    const code = generateOtpCode();
    const expiresAt = new Date(Date.now() + OTP_VALIDITY_MS);
    const hashSecret = this.configService.getOrThrow<string>('OTP_HASH_SECRET');
    const id = randomUUID();
    const otp = await this.prisma.$transaction(async (tx) => {
      await tx.oTP.updateMany({
        where: { userId, type, isUsed: false },
        data: { isUsed: true },
      });
      return tx.oTP.create({
        data: {
          id,
          userId,
          targetEmail,
          codeHash: hashOtpCode(id, code, hashSecret),
          type,
          expiresAt,
        },
      });
    });

    try {
      await this.notificationService.queueOtpEmail(otp.id, isResend, code);
    } catch {
      await this.prisma.oTP.updateMany({
        where: { id: otp.id, isUsed: false },
        data: { isUsed: true },
      });
      await this.redisService.del(cooldownKey);
      throw new ServiceUnavailableException(
        'Could not queue the verification email. Please try again.',
      );
    }
  }

  private codeMatches(otpId: string, code: string, hash: string): boolean {
    if (!/^\d{6}$/.test(code)) return false;
    return verifyOtpHash(
      otpId,
      code,
      hash,
      this.configService.getOrThrow<string>('OTP_HASH_SECRET'),
    );
  }

  private async reserveAttempt(otpId: string): Promise<number> {
    const attempts = await this.redisService.incrementWithExpiry(
      `otp_attempts:${otpId}`,
      600,
    );
    if (attempts > OTP_MAX_ATTEMPTS) {
      await this.prisma.oTP.updateMany({
        where: { id: otpId, isUsed: false },
        data: { isUsed: true },
      });
      throw new TooManyAttemptsException();
    }
    return attempts;
  }

  private async clearAttemptState(otpId: string): Promise<void> {
    await this.redisService.del(`otp_attempts:${otpId}`);
  }

  private async createLoginResponse(user: {
    id: string;
    email: string | null;
    name?: string | null;
    avatar?: string | null;
    phoneNumber?: string | null;
    role: UserRole;
  }) {
    const payload = { sub: user.id, email: user.email, role: user.role };
    const { accessToken, refreshToken } = generateTokens(
      this.jwtService,
      this.configService,
      payload,
    );
    const ttl = durationToSeconds(
      this.configService.get<string>('REFRESH_TOKEN_EXPIRES_IN'),
      '30d',
    );
    await this.redisService.set(`refresh_token:${user.id}`, refreshToken, ttl);
    return ResponseHelper.success(
      {
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          avatar: user.avatar,
          phoneNumber: user.phoneNumber,
          role: user.role,
        },
      },
      'Authentication successful',
    );
  }
}
