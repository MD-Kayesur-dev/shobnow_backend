import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

const DURATION_SECONDS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 60 * 60,
  d: 24 * 60 * 60,
};

export const durationToSeconds = (value: string | undefined, fallback: string): number => {
  const duration = value || fallback;
  const match = /^(\d+)\s*(s|m|h|d)$/i.exec(duration);
  if (!match) throw new Error(`Invalid token lifetime: ${duration}`);
  return Number(match[1]) * DURATION_SECONDS[match[2].toLowerCase()];
};

export const generateTokens = (
  jwtService: JwtService,
  configService: ConfigService,
  payload: any,
) => {
  const accessToken = jwtService.sign(payload);
  const refreshExpiresIn = configService.get<string>('REFRESH_TOKEN_EXPIRES_IN') || '30d';

  const refreshSecret = configService.get<string>(
    'jwt.refreshSecret',
  ) as string;
  const refreshToken = jwtService.sign(payload, {
    secret: refreshSecret,
    expiresIn: refreshExpiresIn as any,
  });

  return { accessToken, refreshToken };
};
