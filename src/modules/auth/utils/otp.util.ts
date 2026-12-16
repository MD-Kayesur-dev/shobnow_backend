import { createHmac, randomInt, timingSafeEqual } from 'crypto';

export const generateOtpCode = (): string =>
  randomInt(100_000, 1_000_000).toString();

export const hashOtpCode = (
  otpId: string,
  code: string,
  secret: string,
): string =>
  createHmac('sha256', secret).update(`${otpId}:${code}`).digest('hex');

export const verifyOtpHash = (
  otpId: string,
  code: string,
  expectedHash: string,
  secret: string,
): boolean => {
  const actual = Buffer.from(hashOtpCode(otpId, code, secret), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};
