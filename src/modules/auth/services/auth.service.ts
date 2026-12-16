import { Injectable, Logger, Optional, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as bcrypt from 'bcrypt';
import { RegisterDto } from '../dto/register.dto';
import { SaveAddressDto } from '../dto/save-address.dto';
import { LoginDto } from '../dto/login.dto';
import { DeleteAccountDto } from '../dto/delete-account.dto';
import { UpdateMyProfileDto } from '../dto/update-profile.dto';
import {
  UserRole,
  UserStatus,
  OtpType,
} from '../../../../prisma/generated/client';
import { ResponseHelper } from '../../../common/helpers/response.helper';
import { OtpService } from './otp.service';
import {
  AccountVerificationRequiredException,
  ConflictException,
  InvalidCredentialsException,
  UnauthorizedException,
} from '../../../common/exceptions/business.exception';

import { ConfigService } from '@nestjs/config';
import { durationToSeconds, generateTokens } from '../utils/token.util';
import { RedisService } from '../../../shared/redis/redis.service';
import { StorageService } from '../../../shared/storage/storage.service';

interface AuthActivityContext {
  requestId?: string;
  deviceId?: string;
  ipAddress?: string;
  userAgent?: string;
  method?: string;
  path?: string;
  setUserId?: (userId: string) => void;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly otpService: OtpService,
    private readonly eventEmitter: EventEmitter2,
    private readonly redisService: RedisService,
    @Optional() private readonly storageService?: StorageService,
  ) {}

  async getSavedAddresses(userId: string) {
    const addresses = await this.prisma.savedAddress.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
    });
    return ResponseHelper.success(addresses, 'Saved addresses retrieved successfully');
  }

  async updateMyProfile(
    userId: string,
    dto: UpdateMyProfileDto,
    avatarFile?: Express.Multer.File,
    activityContext?: AuthActivityContext,
  ) {
    const updateData: {
      name?: string;
      phoneNumber?: string | null;
      avatar?: string | null;
    } = {};

    if (dto.name !== undefined) {
      updateData.name = dto.name.trim();
    }

    if (dto.phoneNumber !== undefined) {
      const normalizedPhone = dto.phoneNumber.trim();
      updateData.phoneNumber = normalizedPhone || null;
    }

    if (avatarFile) {
      if (!this.storageService) {
        throw new ServiceUnavailableException('Image storage service is unavailable');
      }
      updateData.avatar = await this.storageService.uploadToImgbb(avatarFile);
    } else if (dto.removeAvatar) {
      updateData.avatar = null;
    } else if (dto.avatar !== undefined) {
      updateData.avatar = dto.avatar.trim() || null;
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        avatar: true,
        phoneNumber: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });

    try {
      await this.eventEmitter.emitAsync('activity.log', {
        type: 'PROFILE_UPDATED',
        message: 'User updated personal profile details',
        metadata: {
          userId,
          updatedFields: Object.keys(updateData),
        },
        context: activityContext,
      });
    } catch (error) {
      this.logger.error(
        `Profile updated but activity log failed for user ${userId}`,
        error instanceof Error ? error.stack : undefined,
      );
    }

    return ResponseHelper.success(updatedUser, 'Profile updated successfully');
  }

  async saveAddress(userId: string, dto: SaveAddressDto) {
    const addressLine = dto.addressLine.trim();
    const city = dto.city.trim();
    const deliveryArea = dto.deliveryArea ?? 'inside';
    const isDefault = dto.isDefault ?? true;

    const saved = await this.prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.savedAddress.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      const existing = await tx.savedAddress.findFirst({ where: { userId, addressLine, city, deliveryArea } });
      const data = {
          label: dto.label?.trim() || 'Home',
          recipientName: dto.recipientName?.trim() || null,
          recipientPhone: dto.recipientPhone?.trim() || null,
          isDefault,
      };
      if (existing) return tx.savedAddress.update({ where: { id: existing.id }, data });
      return tx.savedAddress.create({ data: { userId, addressLine, city, deliveryArea, ...data } });
    });
    return ResponseHelper.success(saved, 'Address saved to your profile');
  }

  async register(dto: RegisterDto, activityContext?: AuthActivityContext) {
    if (dto.password !== dto.confirmPassword) {
      throw new ConflictException('Passwords do not match');
    }
    const email = dto.email.trim().toLowerCase();
    const name = dto.name.trim();
    if (!name) throw new ConflictException('Name is required');
    const phoneNumber = dto.phoneNumber?.trim() || null;

    const saltRounds = this.configService.get<number>(
      'app.bcryptSaltRounds',
    ) as number;
    const hashedPassword = await bcrypt.hash(dto.password, saltRounds);

    // Let the database's unique email index arbitrate concurrent registrations;
    // a separate find-then-create can race when two requests arrive together.
    let user: {
      id: string;
      name: string | null;
      email: string | null;
      phoneNumber: string | null;
      role: UserRole;
    };
    try {
      user = await this.prisma.$transaction(async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            name,
            email,
            phoneNumber,
            password: hashedPassword,
            role: UserRole.USER,
            status: UserStatus.PENDING_VERIFICATION,
          },
        });
        if (activityContext?.deviceId) {
          await tx.userDevice.upsert({
            where: {
              userId_deviceId: {
                userId: createdUser.id,
                deviceId: activityContext.deviceId,
              },
            },
            create: {
              userId: createdUser.id,
              deviceId: activityContext.deviceId,
              lastLinkedAt: new Date(),
            },
            update: { lastLinkedAt: new Date() },
          });
        }
        return createdUser;
      });
    } catch (error) {
      const isUniqueViolation =
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === 'P2002';
      if (isUniqueViolation) {
        const existingUser = await this.prisma.user.findUnique({
          where: { email },
          select: { id: true, status: true },
        });
        if (existingUser) {
          activityContext?.setUserId?.(existingUser.id);
          if (existingUser.status === UserStatus.PENDING_VERIFICATION) {
            await this.otpService.sendOtp({
              email,
              type: OtpType.ACCOUNT_VERIFY,
            });
            throw new AccountVerificationRequiredException();
          }
          throw new ConflictException('User with this email already exists');
        }
      }
      throw error;
    }
    activityContext?.setUserId?.(user.id);

    // Keep the account pending verification if the queue is temporarily down;
    // the user can request a fresh OTP without registering again.
    await this.otpService.sendOtp({
      email,
      type: OtpType.ACCOUNT_VERIFY,
    });

    await this.eventEmitter.emitAsync('activity.log', {
      type: 'USER_REGISTERED',
      message: `${user.email} joined the platform`,
      metadata: { userId: user.id },
      context: activityContext,
    });

    return ResponseHelper.created(
      {
        id: user.id,
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        role: user.role,
      },
      'Registration successful. Please check your email for the verification code.',
    );
  }

  async localCosmeticsTestLogin(activityContext?: AuthActivityContext) {
    const email = 'local-cosmetics-user@shobnow.test';
    const now = new Date();
    const user = await this.prisma.user.upsert({
      where: { email },
      create: {
        email,
        name: 'Local Cosmetics Test User',
        role: UserRole.USER,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: now,
      },
      update: {
        name: 'Local Cosmetics Test User',
        status: UserStatus.ACTIVE,
        emailVerifiedAt: now,
        lastLoginAt: now,
      },
      select: { id: true, name: true, email: true, avatar: true, phoneNumber: true, role: true },
    });
    activityContext?.setUserId?.(user.id);
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });

    const payload = { sub: user.id, email: user.email, role: user.role };
    const { accessToken, refreshToken } = generateTokens(this.jwtService, this.configService, payload);
    const refreshTtl = durationToSeconds(
      this.configService.get<string>('REFRESH_TOKEN_EXPIRES_IN'),
      '30d',
    );
    await this.redisService.set(`refresh_token:${user.id}`, refreshToken, refreshTtl);
    await this.eventEmitter.emitAsync('activity.log', {
      type: 'USER_LOGIN',
      message: 'Local cosmetics test user signed in',
      metadata: { userId: user.id, localTestLogin: true },
      context: activityContext,
    });

    return ResponseHelper.success(
      { accessToken, refreshToken, user },
      'Local cosmetics test session created',
    );
  }

  async login(dto: LoginDto, activityContext?: AuthActivityContext) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    if (!user || !user.password) {
      throw new InvalidCredentialsException();
    }
    activityContext?.setUserId?.(user.id);

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) {
      throw new InvalidCredentialsException();
    }

    if (user.status === UserStatus.PENDING_VERIFICATION) {
      await this.otpService.sendOtp({
        email: user.email!,
        type: OtpType.ACCOUNT_VERIFY,
      });
      await this.eventEmitter.emitAsync('activity.log', {
        type: 'LOGIN_VERIFICATION_REQUIRED',
        message: `Email verification required for ${user.email}`,
        metadata: { userId: user.id },
        context: activityContext,
      });
      return ResponseHelper.success(
        {
          requiresVerification: true,
          nextStep: 'VERIFY_EMAIL',
          email: user.email,
        },
        'Your account is not verified. Continue to email verification; request a new code there if the previous one expired.',
      );
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException(
        `Your account is currently ${user.status}. Please contact support.`,
      );
    }

    // Require the email challenge after the password is valid; no session tokens
    // are issued until the purpose-bound login OTP is consumed.
    await this.eventEmitter.emitAsync('activity.log', {
      type: 'LOGIN_OTP_REQUESTED',
      message: `Login verification requested for ${user.email}`,
      metadata: { userId: user.id },
      context: activityContext,
    });
    return this.otpService.startLoginOtp(user.id);
  }

  async refreshToken(
    refreshTokenValue: string,
    activityContext?: AuthActivityContext,
  ) {
    let decoded: { sub?: string };
    try {
      const refreshSecret = this.configService.get<string>(
        'jwt.refreshSecret',
      ) as string;
      decoded = this.jwtService.verify<{ sub?: string }>(refreshTokenValue, {
        secret: refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (!decoded.sub) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
    activityContext?.setUserId?.(decoded.sub);

    const user = await this.prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        name: true,
        email: true,
        avatar: true,
        phoneNumber: true,
        role: true,
        status: true,
      },
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const { accessToken, refreshToken } = generateTokens(
      this.jwtService,
      this.configService,
      { sub: user.id, email: user.email, role: user.role },
    );
    const ttlSeconds = durationToSeconds(
      this.configService.get<string>('REFRESH_TOKEN_EXPIRES_IN'),
      '30d',
    );
    const rotated = await this.redisService.rotateRefreshToken(
      user.id,
      refreshTokenValue,
      refreshToken,
      ttlSeconds,
    );
    if (!rotated) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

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
      'Token refreshed successfully',
    );
  }

  async logout(userId: string, activityContext?: AuthActivityContext) {
    const accessTokenTtl = durationToSeconds(
      this.configService.get<string>('ACCESS_TOKEN_EXPIRES_IN'),
      '15m',
    );
    // Atomically revoke refresh and access tokens so a concurrent refresh
    // cannot recreate a session after logout has completed.
    await this.redisService.revokeUserSession(
      userId,
      Math.floor(Date.now() / 1000).toString(),
      accessTokenTtl + 60,
    );

    try {
      await this.eventEmitter.emitAsync('activity.log', {
        type: 'USER_LOGOUT',
        message: 'User logged out',
        metadata: { userId },
        context: activityContext,
      });
    } catch (error) {
      this.logger.error(
        `Logout succeeded but its activity log failed for user ${userId}`,
        error instanceof Error ? error.stack : undefined,
      );
    }

    return ResponseHelper.success(null, 'Logged out successfully');
  }

  async deleteAccount(
    userId: string,
    dto: DeleteAccountDto,
    activityContext?: AuthActivityContext,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, password: true, role: true, status: true },
    });
    if (!user) throw new UnauthorizedException('Account is unavailable');
    if (!user.password) {
      throw new UnauthorizedException(
        'Set a password for your account before permanently deleting it',
      );
    }
    if (!(await bcrypt.compare(dto.currentPassword, user.password))) {
      throw new InvalidCredentialsException();
    }

    if (user.role === UserRole.ADMIN) {
      const activeAdminCount = await this.prisma.user.count({
        where: { role: UserRole.ADMIN, status: UserStatus.ACTIVE },
      });
      if (activeAdminCount <= 1) {
        throw new ConflictException(
          'The last active admin account cannot be deleted',
        );
      }
    }

    const accessTokenTtl = durationToSeconds(
      this.configService.get<string>('ACCESS_TOKEN_EXPIRES_IN'),
      '15m',
    );
    await this.redisService.revokeUserSession(
      user.id,
      Math.floor(Date.now() / 1000).toString(),
      accessTokenTtl + 60,
    );

    await this.prisma.$transaction(async (tx) => {
      // Keep the audit record independent of the user foreign key so it survives
      // the hard delete and remains filterable by the deleted user's ID.
      await tx.activityLog.create({
        data: {
          category: 'AUTH',
          action: 'ACCOUNT_DELETED',
          description: 'User permanently deleted their account',
          resource: 'auth',
          resourceId: user.id,
          method: activityContext?.method ?? 'DELETE',
          path: activityContext?.path ?? '/api/v1/auth/me',
          statusCode: 200,
          requestId: activityContext?.requestId,
          deviceId: activityContext?.deviceId,
          ipAddress: activityContext?.ipAddress,
          userAgent: activityContext?.userAgent,
          metadata: { deletedUserId: user.id },
        },
      });
      await tx.user.delete({ where: { id: user.id } });
    });

    return ResponseHelper.success(
      null,
      'Your account was permanently deleted. Related authentication data was removed; audit and error logs were retained.',
    );
  }
}
