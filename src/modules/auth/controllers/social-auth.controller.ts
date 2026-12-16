import {
  Body,
  Controller,
  Get,
  Logger,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { OAuthExchangeDto } from '../dto/oauth-exchange.dto';
import { SocialAuthService } from '../services/social-auth.service';
import { RequestWithContext } from '../../../common/interfaces/request-context.interface';
import { setRefreshCookie } from '../utils/refresh-cookie.util';

@ApiTags('(Auth) Social sign-in')
@Controller('auth')
export class SocialAuthController {
  private readonly logger = new Logger(SocialAuthController.name);

  constructor(private readonly socialAuth: SocialAuthService) {}

  @Get('oauth/:provider')
  @ApiOperation({ summary: 'Redirect to Google, Facebook, or TikTok sign-in' })
  async begin(@Param('provider') provider: string, @Res() res: Response) {
    try {
      return res.redirect(await this.socialAuth.begin(provider));
    } catch {
      return res.status(503).json({ message: 'This social sign-in provider is not configured' });
    }
  }

  @Get('oauth/:provider/callback')
  @ApiOperation({ summary: 'OAuth provider callback' })
  async callback(
    @Param('provider') provider: string,
    @Req() request: RequestWithContext,
    @Res() res: Response,
    @Query('code') code?: string,
    @Query('state') state?: string,
    @Query('error') providerError?: string,
  ) {
    if (!code || !state || providerError) {
      this.logger.warn(`OAuth callback rejected for ${provider}; providerError=${providerError || 'none'}; hasCode=${Boolean(code)}; hasState=${Boolean(state)}`);
      return res.redirect(this.socialAuth.errorRedirect('social_sign_in_failed'));
    }
    try {
      const destination = await this.socialAuth.complete(
        provider,
        code,
        state,
        request.deviceId,
        request,
      );
      return res.redirect(destination);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown OAuth callback error';
      this.logger.error(`OAuth callback failed for ${provider}: ${reason}`);
      return res.redirect(await this.socialAuth.errorRedirect('social_sign_in_failed'));
    }
  }

  @Post('oauth/exchange')
  @ApiOperation({ summary: 'Exchange one-time OAuth handoff code for app tokens' })
  async exchange(
    @Body() dto: OAuthExchangeDto,
    @Req() request: RequestWithContext,
    @Res({ passthrough: true }) response: Response,
  ) {
    const session = await this.socialAuth.exchange(dto.code, request);
    setRefreshCookie(response, session.refreshToken);
    return {
      accessToken: session.accessToken,
      user: session.user,
    };
  }

  @Post('oauth/:provider/link')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Start linking a social account to the signed-in account' })
  async link(@Param('provider') provider: string, @CurrentUser() user: { id: string }) {
    const authorizeUrl = await this.socialAuth.begin(provider, user.id);
    return { authorizeUrl };
  }

  @Get('security')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get email, password, and connected provider status for account settings' })
  async securityInfo(@CurrentUser() user: { id: string }) {
    return this.socialAuth.securityInfo(user.id);
  }
}
