import { createHash, randomBytes } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NextFunction, Request, Response } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { RequestWithContext } from '../interfaces/request-context.interface';
import { normalizeIpAddress } from '../ip-blocks/ip.util';

const DEVICE_COOKIE_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;
const LAST_SEEN_UPDATE_INTERVAL_MS = 15 * 60 * 1000;

@Injectable()
export class DeviceIdentityService {
  private readonly logger = new Logger(DeviceIdentityService.name);
  private readonly cookieName: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    this.cookieName = this.config.get<string>('DEVICE_COOKIE_NAME') || 'sn_device';
  }

  async middleware(
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> {
    const isTemporaryGuestAssistantRequest =
      request.method === 'POST' &&
      /^\/api\/v1\/assistant\/(chat|transcribe)$/.test(request.path);
    if (
      !request.originalUrl.startsWith('/api/v1/') ||
      request.method === 'OPTIONS' ||
      isTemporaryGuestAssistantRequest
    ) {
      next();
      return;
    }

    try {
      const token = this.readCookie(request.headers.cookie, this.cookieName);
      const tokenHash = token ? this.hashToken(token) : undefined;
      let identity = tokenHash
        ? await this.prisma.deviceIdentity.findUnique({ where: { tokenHash } })
        : null;

      if (!identity || identity.revokedAt) {
        const newToken = randomBytes(32).toString('base64url');
        const now = new Date();
        identity = await this.prisma.deviceIdentity.create({
          data: {
            tokenHash: this.hashToken(newToken),
            firstSeenAt: now,
            lastSeenAt: now,
            lastIpAddress: normalizeIpAddress(request.ip),
            lastUserAgent: this.userAgent(request),
          },
        });
        response.cookie(this.cookieName, newToken, {
          httpOnly: true,
          secure: this.isSecureCookie(),
          sameSite: this.sameSite(),
          maxAge: DEVICE_COOKIE_MAX_AGE_MS,
          path: '/',
        });
      } else {
        const ipAddress = normalizeIpAddress(request.ip);
        const userAgent = this.userAgent(request);
        if (
          Date.now() - identity.lastSeenAt.getTime() >= LAST_SEEN_UPDATE_INTERVAL_MS ||
          identity.lastIpAddress !== ipAddress ||
          identity.lastUserAgent !== userAgent
        ) {
          identity = await this.prisma.deviceIdentity.update({
            where: { id: identity.id },
            data: { lastSeenAt: new Date(), lastIpAddress: ipAddress, lastUserAgent: userAgent },
          });
        }
      }

      (request as RequestWithContext).deviceId = identity.id;
    } catch (error) {
      // Device tracking is a fraud signal, not an authentication credential. Keep the API
      // available during a tracking-store outage and log the gap for operators.
      this.logger.error(
        'Could not identify or update the requesting device',
        error instanceof Error ? error.stack : undefined,
      );
    }

    next();
  }

  private readCookie(cookieHeader: string | undefined, name: string): string | undefined {
    if (!cookieHeader) return undefined;
    const prefix = `${name}=`;
    const part = cookieHeader.split(';').map((entry) => entry.trim()).find((entry) => entry.startsWith(prefix));
    const token = part?.slice(prefix.length);
    return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private userAgent(request: Request): string | null {
    return request.get('user-agent')?.slice(0, 500) || null;
  }

  private sameSite(): 'lax' | 'strict' | 'none' {
    const value = this.config.get<string>('DEVICE_COOKIE_SAME_SITE')?.toLowerCase();
    return value === 'none' || value === 'strict' ? value : 'lax';
  }

  private isSecureCookie(): boolean {
    return this.config.get<string>('NODE_ENV') === 'production' || this.sameSite() === 'none';
  }
}
