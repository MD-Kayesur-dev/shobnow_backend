import { isIP } from 'node:net';

export function normalizeIpAddress(value?: string | null): string | undefined {
  if (!value) return undefined;
  const normalized = value.trim().replace(/^::ffff:/i, '').toLowerCase();
  return isIP(normalized) ? normalized : undefined;
}
