import type { Request, Response } from 'express';
import { durationToSeconds } from './token.util';

export const REFRESH_COOKIE_NAME = 'sn_refresh';
const REFRESH_COOKIE_PATH = '/api/v1/auth';

export function readRefreshCookie(request: Request): string | undefined {
  const prefix = `${REFRESH_COOKIE_NAME}=`;
  const raw = request.headers.cookie
    ?.split(';')
    .map((item) => item.trim())
    .find((item) => item.startsWith(prefix))
    ?.slice(prefix.length);

  if (!raw) return undefined;
  try {
    return decodeURIComponent(raw);
  } catch {
    return undefined;
  }
}

export function setRefreshCookie(response: Response, token: string): void {
  const sameSite = (process.env.COOKIE_SAME_SITE ?? 'lax').toLowerCase();
  const secure = process.env.NODE_ENV === 'production' || sameSite === 'none';
  const maxAgeSeconds = durationToSeconds(
    process.env.REFRESH_TOKEN_EXPIRES_IN,
    '30d',
  );
  response.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure,
    sameSite: sameSite as 'strict' | 'lax' | 'none',
    path: REFRESH_COOKIE_PATH,
    maxAge: maxAgeSeconds * 1000,
  });
}

export function clearRefreshCookie(response: Response): void {
  const sameSite = (process.env.COOKIE_SAME_SITE ?? 'lax').toLowerCase();
  const secure = process.env.NODE_ENV === 'production' || sameSite === 'none';
  response.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure,
    sameSite: sameSite as 'strict' | 'lax' | 'none',
    path: REFRESH_COOKIE_PATH,
  });
}
