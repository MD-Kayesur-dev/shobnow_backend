import { BadRequestException, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service';
import { OtpService } from './otp.service';
import { ForgotPasswordDto } from '../dto/forgot-password.dto';
import { ResetPasswordDto } from '../dto/reset-password.dto';
import { ChangePasswordDto } from '../dto/change-password.dto';
import { OtpType } from '../../../../prisma/generated/client';
import { ResponseHelper } from '../../../common/helpers/response.helper';
import * as bcrypt from 'bcrypt';
import {
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '../../../common/exceptions/business.exception';
import { RedisService } from '../../../shared/redis/redis.service';
import { durationToSeconds } from '../utils/token.util';
import { RequestWithContext } from '../../../common/interfaces/request-context.interface';

@Injectable()
export class PasswordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly otpService: OtpService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {}

  async forgotPassword(dto: ForgotPasswordDto, request?: RequestWithContext) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true },
    });
    if (user && request) request.activityUserId = user.id;
    if (user?.email) {
      await this.otpService.sendOtp({ email, type: OtpType.PASSWORD_RESET });
    }
    return ResponseHelper.success(
      null,
      'If an account exists for this email, a password reset code has been sent.',
    );
  }

  async resetPassword(dto: ResetPasswordDto, request?: RequestWithContext) {
    let decoded: { sub?: string; purpose?: string; jti?: string };
    try {
      decoded = this.jwtService.verify(dto.resetToken);
    } catch {
      throw new UnauthorizedException('Invalid or expired reset token');
    }

    if (decoded.purpose !== 'reset-password' || !decoded.sub || !decoded.jti) {
      throw new UnauthorizedException('Invalid or expired reset token');
    }
    const grantUserId = await this.redisService.getdel(
      `password_reset:${decoded.jti}`,
    );
    if (grantUserId !== decoded.sub) {
      throw new UnauthorizedException('Invalid or expired reset token');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: decoded.sub },
      select: { id: true },
    });
    if (!user) throw new UnauthorizedException('Invalid or expired reset token');
    if (request) request.activityUserId = user.id;

    this.assertPasswordLength(dto.newPassword);
    await this.revokeSessions(user.id);
    const hashedPassword = await bcrypt.hash(dto.newPassword, this.bcryptRounds());
    await this.prisma.user.update({
      where: { id: user.id },
      data: { password: hashedPassword },
    });

    return ResponseHelper.success(
      null,
      'Password reset successful. Please sign in with your new password.',
    );
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.password) {
      throw new NotFoundException('User');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.oldPassword,
      user.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid old password');
    }

    if (await bcrypt.compare(dto.newPassword, user.password)) {
      throw new ConflictException('New password must be different from the current password');
    }

    this.assertPasswordLength(dto.newPassword);
    await this.revokeSessions(userId);
    const hashedPassword = await bcrypt.hash(dto.newPassword, this.bcryptRounds());
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    return ResponseHelper.success(
      null,
      'Password changed successfully. Please sign in again.',
    );
  }

  private bcryptRounds(): number {
    return this.configService.get<number>('app.bcryptSaltRounds') || 10;
  }

  private assertPasswordLength(password: string): void {
    if (Buffer.byteLength(password, 'utf8') > 72) {
      throw new BadRequestException('Password must be no more than 72 UTF-8 bytes');
    }
  }

  private async revokeSessions(userId: string): Promise<void> {
    const accessTokenTtl = durationToSeconds(
      this.configService.get<string>('ACCESS_TOKEN_EXPIRES_IN'),
      '15m',
    );
    await this.redisService.revokeUserSession(
      userId,
      Math.floor(Date.now() / 1000).toString(),
      accessTokenTtl + 60,
    );
  }
}
