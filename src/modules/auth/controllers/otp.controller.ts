import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { OtpService } from '../services/otp.service';
import { SendOtpDto } from '../dto/send-otp.dto';
import { ResendOtpDto } from '../dto/resend-otp.dto';
import { VerifyOtpDto } from '../dto/verify-otp.dto';
import {
  RequestEmailChangeDto,
  VerifyEmailChangeDto,
} from '../dto/email-change.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequestWithContext } from '../../../common/interfaces/request-context.interface';
import {
  ThrottleOtp,
  ThrottleOtpResend,
} from '../../../common/decorators/throttle.decorator';
import { setRefreshCookie } from '../utils/refresh-cookie.util';

@ApiTags('(Auth) OTP')
@Controller('auth')
export class AuthOtpController {
  constructor(private readonly otpService: OtpService) {}

  @Post('send-otp')
  @ThrottleOtp()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send OTP by email' })
  @ApiResponse({ status: 200, description: 'OTP sent successfully' })
  async sendOtp(
    @Body() dto: SendOtpDto,
    @Req() request: RequestWithContext,
  ) {
    return this.otpService.sendOtp(dto, false, request);
  }

  @Post('resend-otp')
  @ThrottleOtpResend()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Resend a verification code; LOGIN also requires its challengeId',
  })
  @ApiResponse({ status: 200, description: 'OTP resent successfully' })
  async resendOtp(
    @Body() dto: ResendOtpDto,
    @Req() request: RequestWithContext,
  ) {
    return this.otpService.resendOtp(dto, request);
  }

  @Post('verify-otp')
  @ThrottleOtp()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Verify account, password reset, or login OTP; EMAIL_CHANGE uses its dedicated route',
  })
  @ApiResponse({ status: 200, description: 'OTP verified successfully' })
  @ApiResponse({ status: 400, description: 'Invalid or expired OTP' })
  async verifyOtp(
    @Body() dto: VerifyOtpDto,
    @Req() request: RequestWithContext,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.otpService.verifyOtp(dto, request.deviceId, request);
    const data = result?.data as
      | { accessToken?: string; refreshToken?: string; user?: unknown }
      | undefined;
    if (data?.accessToken && data.refreshToken && data.user) {
      setRefreshCookie(response, data.refreshToken);
      return {
        ...result,
        data: { accessToken: data.accessToken, user: data.user },
      };
    }
    return result;
  }

  @Post('email/change/request')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ThrottleOtp()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send a verification code to add or change the account email',
  })
  async requestEmailChange(
    @CurrentUser() user: { id: string },
    @Body() dto: RequestEmailChangeDto,
  ) {
    return this.otpService.requestEmailChange(user.id, dto.email);
  }

  @Post('email/change/verify')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ThrottleOtp()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify and save the new account email' })
  async verifyEmailChange(
    @CurrentUser() user: { id: string },
    @Body() dto: VerifyEmailChangeDto,
  ) {
    return this.otpService.verifyEmailChange(user.id, dto.email, dto.code);
  }
}
