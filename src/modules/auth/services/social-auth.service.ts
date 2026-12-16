import {
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, createPublicKey, createVerify, randomBytes } from 'crypto';
import { UserRole, UserStatus, OtpType } from '../../../../prisma/generated/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';
import { OtpService } from './otp.service';
import { durationToSeconds, generateTokens } from '../utils/token.util';
import { RequestWithContext } from '../../../common/interfaces/request-context.interface';

export type SocialProvider = 'google' | 'facebook' | 'tiktok';

interface OAuthState {
  provider: SocialProvider;
  nonce: string;
  codeVerifier?: string;
  linkUserId?: string;
}

interface SocialProfile {
  subject: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  avatar: string | null;
}

@Injectable()
export class SocialAuthService {
  private readonly logger = new Logger(SocialAuthService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly jwt: JwtService,
    private readonly otp: OtpService,
  ) {}

  async begin(providerValue: string, linkUserId?: string): Promise<string> {
    const provider = this.validateProvider(providerValue);
    const config = this.providerConfig(provider);
    const state = randomBytes(32).toString('base64url');
    const nonce = randomBytes(32).toString('base64url');
    const codeVerifier = provider === 'google' || provider === 'tiktok'
      ? randomBytes(48).toString('base64url')
      : undefined;
    const data: OAuthState = { provider, nonce, codeVerifier, ...(linkUserId && { linkUserId }) };
    await this.redis.set(`oauth_state:${state}`, JSON.stringify(data), 600);

    const url = new URL(config.authorizationUrl);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('state', state);
    url.searchParams.set('redirect_uri', config.redirectUri);
    if (provider === 'google') {
      url.searchParams.set('client_id', config.clientId);
      url.searchParams.set('scope', 'openid email profile');
      url.searchParams.set('nonce', nonce);
      url.searchParams.set('code_challenge', createHash('sha256').update(codeVerifier!).digest('base64url'));
      url.searchParams.set('code_challenge_method', 'S256');
    } else if (provider === 'facebook') {
      url.searchParams.set('client_id', config.clientId);
      url.searchParams.set('scope', 'public_profile,email');
    } else {
      url.searchParams.set('client_key', config.clientId);
      url.searchParams.set('scope', 'user.info.basic');
      url.searchParams.set('code_challenge', createHash('sha256').update(codeVerifier!).digest('hex'));
      url.searchParams.set('code_challenge_method', 'S256');
    }
    return url.toString();
  }

  async complete(
    providerValue: string,
    code: string,
    state: string,
    deviceId?: string,
    request?: RequestWithContext,
  ): Promise<string> {
    const provider = this.validateProvider(providerValue);
    const savedState = await this.redis.getdel(`oauth_state:${state}`);
    if (!savedState) throw new UnauthorizedException('OAuth state is invalid or expired');
    const stateData = JSON.parse(savedState) as OAuthState;
    if (stateData.provider !== provider) throw new UnauthorizedException('OAuth state is invalid');

    try {
      const profile = await this.fetchProfile(provider, code, stateData.nonce, stateData.codeVerifier);
      if (!profile.subject) throw new UnauthorizedException('Provider did not return a stable account identifier');
      const user = stateData.linkUserId
        ? await this.linkAccount(stateData.linkUserId, provider, profile)
        : await this.findOrCreateUser(provider, profile);
      if (request) request.activityUserId = user.id;

      if (deviceId) {
        await this.prisma.userDevice.upsert({
          where: { userId_deviceId: { userId: user.id, deviceId } },
          create: { userId: user.id, deviceId, lastLinkedAt: new Date() },
          update: { lastLinkedAt: new Date() },
        });
      }

      if (user.status !== UserStatus.ACTIVE) {
        if (user.status === UserStatus.PENDING_VERIFICATION && user.email && !user.emailVerifiedAt) {
          await this.otp.sendOtp({ email: user.email, type: OtpType.ACCOUNT_VERIFY });
          return this.frontendResult({ error: 'email_verification_required' });
        }
        return this.frontendResult({ error: 'account_unavailable' });
      }

      if (!stateData.linkUserId) {
        const ttl = durationToSeconds(
          this.config.get<string>('REFRESH_TOKEN_EXPIRES_IN'),
          '30d',
        );
        const tokens = generateTokens(this.jwt, this.config, {
          sub: user.id,
          email: user.email,
          role: user.role,
        });
        await this.redis.set(`refresh_token:${user.id}`, tokens.refreshToken, ttl);
        const handoff = randomBytes(32).toString('base64url');
        await this.redis.set(
          `oauth_handoff:${handoff}`,
          JSON.stringify({ ...tokens, userId: user.id }),
          60,
        );
        return this.frontendResult({ code: handoff });
      }
      return this.frontendResult({ linked: provider });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown OAuth callback error';
      this.logger.error(`OAuth completion failed for ${provider}: ${reason}`);
      if (error instanceof ConflictException || error instanceof UnauthorizedException) throw error;
      return this.frontendResult({ error: 'social_sign_in_failed' });
    }
  }

  async exchange(code: string, request?: RequestWithContext) {
    const handoff = await this.redis.getdel(`oauth_handoff:${code}`);
    if (!handoff) throw new UnauthorizedException('Sign-in code is invalid or expired');
    const session = JSON.parse(handoff) as {
      accessToken: string;
      refreshToken: string;
      userId: string;
    };
    if (request) request.activityUserId = session.userId;
    const user = await this.prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, name: true, email: true, avatar: true, phoneNumber: true, role: true, status: true },
    });
    const storedRefreshToken = await this.redis.get(`refresh_token:${session.userId}`);
    if (!user || user.status !== UserStatus.ACTIVE || storedRefreshToken !== session.refreshToken) {
      throw new UnauthorizedException('Account is unavailable');
    }
    const { status: _status, ...publicUser } = user;
    return { accessToken: session.accessToken, refreshToken: session.refreshToken, user: publicUser };
  }

  async securityInfo(userId: string) {
    const [user, accounts] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerifiedAt: true, password: true } }),
      this.prisma.oAuthAccount.findMany({
        where: { userId },
        select: { provider: true, email: true, emailVerified: true, displayName: true, avatarUrl: true, createdAt: true },
      }),
    ]);
    if (!user) throw new UnauthorizedException('Account is unavailable');
    return {
      email: user.email,
      emailVerified: Boolean(user.emailVerifiedAt),
      hasPassword: Boolean(user.password),
      providers: accounts,
      passwordSetupAvailable: Boolean(user.emailVerifiedAt),
    };
  }

  errorRedirect(error: string): string {
    return this.frontendResult({ error });
  }

  private async findOrCreateUser(provider: SocialProvider, profile: SocialProfile) {
    const account = await this.prisma.oAuthAccount.findUnique({
      where: { provider_providerAccountId: { provider: provider.toUpperCase(), providerAccountId: profile.subject } },
      include: { user: true },
    });
    if (account) {
      await this.prisma.user.update({ where: { id: account.userId }, data: { lastLoginAt: new Date() } });
      return account.user;
    }

    if (profile.email) {
      const existing = await this.prisma.user.findUnique({ where: { email: profile.email } });
      if (existing) {
        throw new ConflictException('An account already uses this email. Sign in to that account, then connect this provider in security settings.');
      }
    }

    const verified = profile.emailVerified && Boolean(profile.email);
    return this.prisma.user.create({
      data: {
        name: profile.name,
        email: profile.email,
        avatar: profile.avatar,
        role: UserRole.USER,
        status: verified || !profile.email ? UserStatus.ACTIVE : UserStatus.PENDING_VERIFICATION,
        emailVerifiedAt: verified ? new Date() : null,
        lastLoginAt: new Date(),
        oauthAccounts: {
          create: {
            provider: provider.toUpperCase(),
            providerAccountId: profile.subject,
            email: profile.email,
            emailVerified: profile.emailVerified,
            displayName: profile.name,
            avatarUrl: profile.avatar,
          },
        },
      },
    });
  }

  private async linkAccount(userId: string, provider: SocialProvider, profile: SocialProfile) {
    const existing = await this.prisma.oAuthAccount.findUnique({
      where: { provider_providerAccountId: { provider: provider.toUpperCase(), providerAccountId: profile.subject } },
    });
    if (existing && existing.userId !== userId) throw new ConflictException('This provider account is already connected to another account');
    if (!existing) {
      await this.prisma.oAuthAccount.create({
        data: {
          userId,
          provider: provider.toUpperCase(),
          providerAccountId: profile.subject,
          email: profile.email,
          emailVerified: profile.emailVerified,
          displayName: profile.name,
          avatarUrl: profile.avatar,
        },
      });
    }
    return this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
  }

  private async fetchProfile(provider: SocialProvider, code: string, nonce: string, codeVerifier?: string): Promise<SocialProfile> {
    const config = this.providerConfig(provider);
    const form = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: config.redirectUri,
      client_id: config.clientId,
      client_secret: config.clientSecret,
    });
    if (provider === 'tiktok') {
      form.delete('client_id');
      form.delete('client_secret');
      form.set('client_key', config.clientId);
      form.set('client_secret', config.clientSecret);
    }
    if ((provider === 'google' || provider === 'tiktok') && codeVerifier) {
      form.set('code_verifier', codeVerifier);
    }
    const token = await this.postForm(config.tokenUrl, form);

    if (provider === 'google') {
      const claims = await this.verifyGoogleIdToken(String(token.id_token || ''), config.clientId, nonce);
      return {
        subject: String(claims.sub),
        email: typeof claims.email === 'string' ? claims.email.toLowerCase() : null,
        emailVerified: claims.email_verified === true || claims.email_verified === 'true',
        name: typeof claims.name === 'string' ? claims.name : null,
        avatar: typeof claims.picture === 'string' ? claims.picture : null,
      };
    }

    const accessToken = String(token.access_token || '');
    if (!accessToken) throw new UnauthorizedException('Provider did not return an access token');
    if (provider === 'facebook') {
      const appToken = `${config.clientId}|${config.clientSecret}`;
      const debug = await this.getJson(`https://graph.facebook.com/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(appToken)}`);
      const tokenData = debug.data;
      if (!tokenData?.is_valid || tokenData.app_id !== config.clientId) throw new UnauthorizedException('Facebook token is invalid');
      const me = await this.getJson(`https://graph.facebook.com/me?fields=id,name,email,picture.type(large)&access_token=${encodeURIComponent(accessToken)}`);
      if (!me.id || String(tokenData.user_id) !== String(me.id)) {
        throw new UnauthorizedException('Facebook account does not match its access token');
      }
      return {
        subject: String(me.id || ''),
        email: typeof me.email === 'string' ? me.email.toLowerCase() : null,
        emailVerified: false,
        name: typeof me.name === 'string' ? me.name : null,
        avatar: typeof me.picture?.data?.url === 'string' ? me.picture.data.url : null,
      };
    }

    const me = await this.getJson(`https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url`, {
      Authorization: `Bearer ${accessToken}`,
    });
    const data = me.data?.user;
    return {
      subject: String(data?.open_id || ''),
      email: null,
      emailVerified: false,
      name: typeof data?.display_name === 'string' ? data.display_name : null,
      avatar: typeof data?.avatar_url === 'string' ? data.avatar_url : null,
    };
  }

  private async verifyGoogleIdToken(token: string, audience: string, nonce: string): Promise<Record<string, any>> {
    const parts = token.split('.');
    if (parts.length !== 3) throw new UnauthorizedException('Google ID token is invalid');
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString()) as { kid?: string; alg?: string };
    if (!header.kid || header.alg !== 'RS256') throw new UnauthorizedException('Google ID token is invalid');
    const certs = await this.getJson('https://www.googleapis.com/oauth2/v3/certs');
    const signingKey = certs.keys?.find((key: any) => key.kid === header.kid);
    if (!signingKey || signingKey.kty !== 'RSA' || signingKey.alg !== 'RS256') {
      throw new UnauthorizedException('Google signing key is unavailable');
    }
    const publicKey = createPublicKey({ key: signingKey, format: 'jwk' });
    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    if (!verifier.verify(publicKey, Buffer.from(parts[2], 'base64url'))) {
      throw new UnauthorizedException('Google ID token signature is invalid');
    }
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString()) as Record<string, any>;
    const issuerOk = ['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss);
    const audienceOk = claims.aud === audience || (Array.isArray(claims.aud) && claims.aud.includes(audience));
    if (!issuerOk || !audienceOk || (claims.azp && claims.azp !== audience) || Number(claims.exp) <= Date.now() / 1000 || claims.nonce !== nonce || !claims.sub) {
      throw new UnauthorizedException('Google ID token claims are invalid');
    }
    return claims;
  }

  private providerConfig(provider: SocialProvider) {
    const prefix = provider === 'google' ? 'GOOGLE' : provider === 'facebook' ? 'FACEBOOK' : 'TIKTOK';
    const clientId = this.config.get<string>(`${prefix}_${provider === 'tiktok' ? 'CLIENT_KEY' : provider === 'facebook' ? 'APP_ID' : 'CLIENT_ID'}`);
    const clientSecret = this.config.get<string>(`${prefix}_${provider === 'facebook' ? 'APP_SECRET' : 'CLIENT_SECRET'}`);
    const redirectUri = this.config.get<string>(`${prefix}_CALLBACK_URL`)
      || `${this.config.get<string>('API_ORIGIN', 'http://localhost:4000')}/api/v1/auth/oauth/${provider}/callback`;
    if (!clientId || !clientSecret) throw new ServiceUnavailableException(`${provider} sign-in is not configured`);
    const endpoints = {
      google: ['https://accounts.google.com/o/oauth2/v2/auth', 'https://oauth2.googleapis.com/token'],
      facebook: ['https://www.facebook.com/dialog/oauth', 'https://graph.facebook.com/oauth/access_token'],
      tiktok: ['https://www.tiktok.com/v2/auth/authorize/', 'https://open.tiktokapis.com/v2/oauth/token/'],
    } as const;
    return { clientId, clientSecret, redirectUri, authorizationUrl: endpoints[provider][0], tokenUrl: endpoints[provider][1] };
  }

  private validateProvider(value: string): SocialProvider {
    if (value === 'google' || value === 'facebook' || value === 'tiktok') return value;
    throw new UnauthorizedException('Unsupported sign-in provider');
  }

  private async postForm(url: string, body: URLSearchParams): Promise<any> {
    const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(10000) });
    const data = await response.json() as any;
    if (!response.ok || data.error) {
      const code = typeof data.error === 'string' ? data.error : 'provider_error';
      const description = typeof data.error_description === 'string' ? data.error_description.slice(0, 180) : '';
      throw new UnauthorizedException(`Provider token exchange rejected (${code})${description ? `: ${description}` : ''}`);
    }
    return data;
  }

  private async getJson(url: string, headers?: Record<string, string>): Promise<any> {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
    const data = await response.json() as any;
    if (!response.ok || data.error) throw new UnauthorizedException('Provider profile verification failed');
    return data;
  }

  private frontendResult(params: Record<string, string>) {
    const frontend = this.config.get<string>('FRONTEND_URL', 'http://localhost:3001');
    const url = new URL('/auth/social/callback', frontend);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    return url.toString();
  }
}
