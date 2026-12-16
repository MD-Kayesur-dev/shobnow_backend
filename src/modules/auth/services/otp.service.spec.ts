import {
  OtpType,
  UserRole,
  UserStatus,
} from '../../../../prisma/generated/client';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../../prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';
import { NotificationService } from '../../../shared/notifications/notification.service';
import { VerifyOtpDto } from '../dto/verify-otp.dto';
jest.mock('../../../shared/notifications/notification.service', () => ({
  NotificationService: class NotificationService {},
}));
import { OtpService } from './otp.service';
import { hashOtpCode } from '../utils/otp.util';
import {
  OtpInvalidException,
  TooManyAttemptsException,
} from '../../../common/exceptions/business.exception';

describe('OtpService', () => {
  const user = {
    id: 'user-1',
    email: 'shopper@example.com',
    name: 'Shopper',
    avatar: null,
    phoneNumber: null,
    role: UserRole.USER,
    status: UserStatus.ACTIVE,
    password: 'hashed',
    emailVerifiedAt: new Date(),
  };
  const hashSecret = 'unit-test-otp-hash-secret-keep-this-private';
  const code = '630194';
  let prisma: any;
  let redis: any;
  let notification: any;
  let service: OtpService;
  let tx: any;

  beforeEach(() => {
    tx = {
      oTP: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn(),
      },
      user: { update: jest.fn().mockResolvedValue(user) },
    };
    prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(user) },
      oTP: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'otp-1',
          userId: user.id,
          type: OtpType.ACCOUNT_VERIFY,
          isUsed: false,
          codeHash: hashOtpCode('otp-1', code, hashSecret),
          expiresAt: new Date(Date.now() + 600_000),
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn((callback) => callback(tx)),
      userDevice: { upsert: jest.fn() },
    };
    redis = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
      setIfAbsent: jest.fn().mockResolvedValue(true),
      incrementWithExpiry: jest.fn().mockResolvedValue(1),
      del: jest.fn().mockResolvedValue(undefined),
    };
    notification = { queueOtpEmail: jest.fn().mockResolvedValue(undefined) };
    const jwt = { sign: jest.fn().mockReturnValue('reset-token') };
    const config = {
      getOrThrow: jest.fn((key: string) =>
        key === 'OTP_HASH_SECRET'
          ? hashSecret
          : 'unit-test-encryption-secret-keep-this-private',
      ),
      get: jest.fn().mockReturnValue('30d'),
    };
    service = new OtpService(
      prisma as unknown as PrismaService,
      notification as unknown as NotificationService,
      jwt as unknown as JwtService,
      config as unknown as ConfigService,
      redis as unknown as RedisService,
    );
  });

  it('rejects an expired or missing OTP', async () => {
    prisma.oTP.findFirst.mockResolvedValue(null);
    await expect(
      service.verifyOtp({
        email: user.email,
        code,
        type: OtpType.ACCOUNT_VERIFY,
      } as VerifyOtpDto),
    ).rejects.toBeInstanceOf(OtpInvalidException);
    expect(prisma.oTP.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ expiresAt: { gt: expect.any(Date) } }),
      }),
    );
  });

  it('rejects an invalid code without consuming the challenge', async () => {
    await expect(
      service.verifyOtp({
        email: user.email,
        code: '000000',
        type: OtpType.ACCOUNT_VERIFY,
      } as VerifyOtpDto),
    ).rejects.toBeInstanceOf(OtpInvalidException);
    expect(redis.incrementWithExpiry).toHaveBeenCalledWith(
      'otp_attempts:otp-1',
      600,
    );
    expect(tx.oTP.updateMany).not.toHaveBeenCalled();
  });

  it('invalidates a challenge after its attempt budget is exhausted', async () => {
    redis.incrementWithExpiry.mockResolvedValue(6);
    await expect(
      service.verifyOtp({
        email: user.email,
        code,
        type: OtpType.ACCOUNT_VERIFY,
      } as VerifyOtpDto),
    ).rejects.toBeInstanceOf(TooManyAttemptsException);
    expect(prisma.oTP.updateMany).toHaveBeenCalledWith({
      where: { id: 'otp-1', isUsed: false },
      data: { isUsed: true },
    });
  });

  it('resends with a new hash and queues email without storing the plaintext code', async () => {
    tx.oTP.create.mockImplementation(({ data }: any) => ({
      ...data,
      id: data.id,
    }));
    prisma.$transaction.mockImplementation(async (callback: any) =>
      callback(tx),
    );
    await service.resendOtp({
      email: user.email,
      type: OtpType.PASSWORD_RESET,
    });

    const createArgs = tx.oTP.create.mock.calls[0][0];
    expect(createArgs.data.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(createArgs.data).not.toHaveProperty('code');
    expect(notification.queueOtpEmail).toHaveBeenCalledWith(
      expect.any(String),
      true,
      expect.stringMatching(/^\d{6}$/),
    );
    expect(redis.setIfAbsent).toHaveBeenCalledWith(
      `otp_cooldown:${user.id}:${OtpType.PASSWORD_RESET}`,
      '1',
      600,
    );
  });

  it('applies the resend cooldown without revealing account eligibility', async () => {
    redis.setIfAbsent.mockResolvedValue(false);
    const result = await service.resendOtp({
      email: user.email,
      type: OtpType.PASSWORD_RESET,
    });
    expect(result.message).toContain('check your inbox and spam folder');
    expect(result.message).toContain('request another after 10 minutes');
    expect(notification.queueOtpEmail).not.toHaveBeenCalled();
  });

  it('consumes a valid account verification code exactly once and activates the user', async () => {
    const result = await service.verifyOtp({
      email: user.email,
      code,
      type: OtpType.ACCOUNT_VERIFY,
    } as VerifyOtpDto);
    expect(tx.oTP.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 'otp-1', isUsed: false }),
        data: { isUsed: true },
      }),
    );
    expect(tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: user.id },
        data: expect.objectContaining({ status: UserStatus.ACTIVE }),
      }),
    );
    expect(result).toBeDefined();
  });
});
