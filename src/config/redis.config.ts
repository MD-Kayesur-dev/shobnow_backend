import { registerAs } from '@nestjs/config';

export default registerAs('redis', () => {
  const rawUrl = process.env.REDIS_URL?.trim();
  let urlParsed:
    | {
        host: string;
        port: number;
        username?: string;
        password?: string;
        tls?: Record<string, unknown>;
      }
    | undefined;

  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      urlParsed = {
        host: parsed.hostname,
        port: parsed.port ? parseInt(parsed.port, 10) : 6379,
        username: parsed.username
          ? decodeURIComponent(parsed.username)
          : undefined,
        password: parsed.password
          ? decodeURIComponent(parsed.password)
          : undefined,
        tls: parsed.protocol === 'rediss:' ? {} : undefined,
      };
    } catch {
      // ignore invalid URL
    }
  }

  const host = urlParsed?.host || process.env.REDIS_HOST || 'localhost';
  const port =
    urlParsed?.port || parseInt(process.env.REDIS_PORT as string, 10) || 6379;
  const username =
    urlParsed?.username || process.env.REDIS_USERNAME || undefined;
  const password =
    urlParsed?.password || process.env.REDIS_PASSWORD || undefined;
  const tls =
    urlParsed?.tls ?? (process.env.REDIS_TLS === 'true' ? {} : undefined);
  const hostPort = parseInt(process.env.REDIS_HOST_PORT as string, 10) || port;

  return {
    url: rawUrl,
    host,
    port,
    username,
    password,
    tls,
    hostPort,
  };
});
