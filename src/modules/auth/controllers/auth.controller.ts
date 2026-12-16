import {
  Body,
  ForbiddenException,
  Delete,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Put,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  ThrottleLogin,
  ThrottleRefreshToken,
  ThrottleRegister,
} from '../../../common/decorators/throttle.decorator';
import { LoginDto } from '../dto/login.dto';
import { RegisterDto } from '../dto/register.dto';
import { AuthService } from '../services/auth.service';
import { RefreshTokenDto } from '../dto/refresh-token.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequestWithContext } from '../../../common/interfaces/request-context.interface';
import { ResponseHelper } from '../../../common/helpers/response.helper';
import { DeleteAccountDto } from '../dto/delete-account.dto';
import { SaveAddressDto } from '../dto/save-address.dto';
import { UpdateMyProfileDto } from '../dto/update-profile.dto';
import { avatarUploadOptions } from '../../../shared/storage/multer-image.options';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { UnauthorizedException } from '../../../common/exceptions/business.exception';
import {
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
} from '../utils/refresh-cookie.util';

@ApiTags('(Auth) Account')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ThrottleRegister()
  @ApiOperation({ summary: 'Register user basic information' })
  @ApiResponse({ status: 201, description: 'User successfully registered' })
  @ApiResponse({
    status: 409,
    description:
      'ACCOUNT_PENDING_VERIFICATION means route the user to email OTP verification; other conflicts mean the email is already registered.',
  })
  async register(@Body() dto: RegisterDto, @Req() request: RequestWithContext) {
    return this.authService.register(dto, this.activityContext(request));
  }

  @Post('login')
  @ThrottleLogin()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify login credentials and send a login verification code',
  })
  @ApiResponse({
    status: 200,
    description:
      'Login code sent. Verify it with /auth/verify-otp using type LOGIN and the returned challengeId.',
  })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(@Body() dto: LoginDto, @Req() request: RequestWithContext) {
    return this.authService.login(dto, this.activityContext(request));
  }

  @Post('local-test-login')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Development-only localhost session for testing the cosmetics chat' })
  @ApiResponse({ status: 200, description: 'Local test user session created' })
  @ApiResponse({ status: 404, description: 'Local test login is disabled' })
  async localTestLogin(
    @Req() request: RequestWithContext,
    @Res({ passthrough: true }) response: Response,
  ) {
    const origin = request.get('origin') ?? '';
    const remoteAddress = request.socket.remoteAddress ?? '';
    const isLoopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remoteAddress);
    const isLocalFrontend = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
    if (
      process.env.NODE_ENV === 'production' ||
      process.env.LOCAL_TEST_LOGIN_ENABLED !== 'true' ||
      !isLoopback ||
      !isLocalFrontend
    ) {
      throw new ForbiddenException('Local test login is available only from the local development frontend.');
    }
    const result = await this.authService.localCosmeticsTestLogin(this.activityContext(request));
    const data = result.data as { accessToken: string; refreshToken: string; user: unknown };
    setRefreshCookie(response, data.refreshToken);
    return { ...result, data: { accessToken: data.accessToken, user: data.user } };
  }

  @Post('refresh-token')
  @ThrottleRefreshToken()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get new access token using refresh token' })
  @ApiResponse({ status: 200, description: 'Token refreshed successfully' })
  @ApiResponse({ status: 401, description: 'Invalid or expired refresh token' })
  async refreshToken(
    @Body() dto: RefreshTokenDto,
    @Req() request: RequestWithContext,
    @Res({ passthrough: true }) response: Response,
  ) {
    const token = readRefreshCookie(request) ?? dto.refreshToken;
    if (!token) {
      throw new UnauthorizedException('Refresh session is missing or expired');
    }
    let result;
    try {
      result = await this.authService.refreshToken(
        token,
        this.activityContext(request),
      );
    } catch (error) {
      clearRefreshCookie(response);
      throw error;
    }
    const data = result.data as {
      accessToken: string;
      refreshToken: string;
      user: unknown;
    };
    setRefreshCookie(response, data.refreshToken);
    return {
      ...result,
      data: {
        accessToken: data.accessToken,
        user: data.user,
      },
    };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get the authenticated user profile' })
  @ApiResponse({ status: 200, description: 'Your profile was retrieved' })
  @ApiResponse({ status: 401, description: 'Missing, invalid, or expired token' })
  getMyProfile(
    @CurrentUser()
    user: {
      id: string;
      name: string | null;
      email: string | null;
      avatar: string | null;
      phoneNumber: string | null;
      role: string;
      status: string;
      emailVerifiedAt: Date | null;
      createdAt: Date;
      lastLoginAt: Date | null;
    },
  ) {
    return ResponseHelper.success(
      {
        id: user.id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        phoneNumber: user.phoneNumber,
        role: user.role,
        status: user.status,
        emailVerifiedAt: user.emailVerifiedAt,
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
      },
      'Profile retrieved successfully',
    );
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @UseInterceptors(FileInterceptor('avatar', avatarUploadOptions))
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary: 'Update the authenticated user name, phone number, and profile image (via ImgBB)',
  })
  @ApiResponse({ status: 200, description: 'Profile updated successfully' })
  @ApiResponse({ status: 400, description: 'Invalid profile details or image file' })
  @ApiResponse({ status: 401, description: 'Missing, invalid, or expired token' })
  updateMyProfile(
    @CurrentUser() user: { id: string },
    @Body() dto: UpdateMyProfileDto,
    @UploadedFile() avatarFile: Express.Multer.File | undefined,
    @Req() request: RequestWithContext,
  ) {
    return this.authService.updateMyProfile(
      user.id,
      dto,
      avatarFile,
      this.activityContext(request),
    );
  }

  @Get('me/addresses')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List the authenticated user’s saved delivery addresses' })
  getMyAddresses(@CurrentUser() user: { id: string }) {
    return this.authService.getSavedAddresses(user.id);
  }

  @Put('me/addresses')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Save or update a delivery address on the user profile' })
  saveMyAddress(@CurrentUser() user: { id: string }, @Body() dto: SaveAddressDto) {
    return this.authService.saveAddress(user.id, dto);
  }

  @Delete('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Permanently delete the authenticated account after password confirmation',
  })
  @ApiResponse({ status: 200, description: 'Account permanently deleted' })
  @ApiResponse({ status: 401, description: 'Invalid password or token' })
  @ApiResponse({ status: 409, description: 'The last active admin cannot be deleted' })
  async deleteMyAccount(
    @CurrentUser() user: { id: string },
    @Body() dto: DeleteAccountDto,
    @Req() request: RequestWithContext,
  ) {
    return this.authService.deleteAccount(
      user.id,
      dto,
      this.activityContext(request),
    );
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout user and invalidate refresh token' })
  @ApiResponse({ status: 200, description: 'User successfully logged out' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async logout(
    @CurrentUser() user: any,
    @Req() request: RequestWithContext,
    @Res({ passthrough: true }) response: Response,
  ) {
    clearRefreshCookie(response);
    return this.authService.logout(user.id, this.activityContext(request));
  }

  private activityContext(request: RequestWithContext) {
    return {
      requestId: request.requestId,
      deviceId: request.deviceId,
      ipAddress: request.ip,
      userAgent: request.get('user-agent'),
      method: request.method,
      path: request.path,
      setUserId: (userId: string) => {
        request.activityUserId = userId;
      },
    };
  }
}
