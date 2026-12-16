import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserStatus } from '../../../../prisma/generated/client';
import { AccountVerificationRequiredException } from '../../../common/exceptions/business.exception';
import { PrismaService } from '../../../prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';
import { OtpService } from './otp.service';
import { AuthService } from './auth.service';
import { RegisterDto } from '../dto/register.dto';
import { LoginDto } from '../dto/login.dto';
import { StorageService } from '../../../shared/storage/storage.service';
import * as bcrypt from 'bcrypt';

jest.mock('../../../shared/notifications/notification.service', () => ({
  NotificationService: class NotificationService {},
}));

describe('AuthService pending account registration', () => {
  afterEach(() => jest.restoreAllMocks());

  it('returns a verification-specific conflict and resends OTP for an existing pending account', async () => {
    const prisma = {
      $transaction: jest.fn().mockRejectedValue({ code: 'P2002' }),
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'pending-user',
          status: UserStatus.PENDING_VERIFICATION,
        }),
      },
    };
    const otpService = {
      sendOtp: jest.fn().mockResolvedValue({ success: true }),
    };
    const service = new AuthService(
      prisma as unknown as PrismaService,
      {} as JwtService,
      { get: jest.fn().mockReturnValue(10) } as unknown as ConfigService,
      otpService as unknown as OtpService,
      { emitAsync: jest.fn().mockResolvedValue([]) } as unknown as EventEmitter2,
      {} as RedisService,
    );
    const dto = {
      name: 'Shopper',
      email: 'shopper@example.com',
      password: 'password123',
      confirmPassword: 'password123',
    } as RegisterDto;

    await expect(service.register(dto)).rejects.toBeInstanceOf(
      AccountVerificationRequiredException,
    );
    expect(otpService.sendOtp).toHaveBeenCalledWith({
      email: 'shopper@example.com',
      type: 'ACCOUNT_VERIFY',
    });
  });

  it('routes a pending user to verification after a correct password without issuing tokens', async () => {
    const passwordHash = await bcrypt.hash('correct-password', 4);
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'pending-user',
          email: 'shopper@example.com',
          password: passwordHash,
          status: UserStatus.PENDING_VERIFICATION,
        }),
      },
    };
    const service = new AuthService(
      prisma as unknown as PrismaService,
      {} as JwtService,
      {} as ConfigService,
      {
        sendOtp: jest.fn().mockResolvedValue({ success: true }),
      } as unknown as OtpService,
      { emitAsync: jest.fn().mockResolvedValue([]) } as unknown as EventEmitter2,
      {} as RedisService,
    );

    const response = await service.login({
      email: 'shopper@example.com',
      password: 'correct-password',
    } as LoginDto);

    expect(response.data).toEqual({
      requiresVerification: true,
      nextStep: 'VERIFY_EMAIL',
      email: 'shopper@example.com',
    });
    expect(response.data).not.toHaveProperty('accessToken');
  });

  it('updates user name, phone number, and uploads avatar to ImgBB via updateMyProfile', async () => {
    const updatedUser = {
      id: 'user-1',
      name: 'Anika Rahman',
      email: 'anika@example.com',
      avatar: 'https://i.ibb.co/demo/avatar.jpg',
      phoneNumber: '+8801712345678',
      role: 'USER',
      status: UserStatus.ACTIVE,
      emailVerifiedAt: null,
      createdAt: new Date(),
      lastLoginAt: null,
    };
    const prisma = {
      user: {
        update: jest.fn().mockResolvedValue(updatedUser),
      },
    };
    const storageService = {
      uploadToImgbb: jest.fn().mockResolvedValue('https://i.ibb.co/demo/avatar.jpg'),
    };
    const service = new AuthService(
      prisma as unknown as PrismaService,
      {} as JwtService,
      {} as ConfigService,
      {} as OtpService,
      { emitAsync: jest.fn().mockResolvedValue([]) } as unknown as EventEmitter2,
      {} as RedisService,
      storageService as unknown as StorageService,
    );

    const mockFile = {
      buffer: Buffer.from('fake-image-bytes'),
      mimetype: 'image/jpeg',
      originalname: 'avatar.jpg',
    } as Express.Multer.File;

    const response = await service.updateMyProfile(
      'user-1',
      { name: 'Anika Rahman', phoneNumber: '+8801712345678' },
      mockFile,
    );

    expect(storageService.uploadToImgbb).toHaveBeenCalledWith(mockFile);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: {
          name: 'Anika Rahman',
          phoneNumber: '+8801712345678',
          avatar: 'https://i.ibb.co/demo/avatar.jpg',
        },
      }),
    );
    expect(response.data).toEqual(updatedUser);
  });
});
