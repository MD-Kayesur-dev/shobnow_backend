import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private redisClient: Redis;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    const host = this.configService.get<string>('redis.host', 'localhost');
    const port = this.configService.get<number>('redis.port', 6380);
    const username = this.configService.get<string>('redis.username');
    const password = this.configService.get<string>('redis.password');
    const tls = this.configService.get<Record<string, unknown>>('redis.tls');

    this.redisClient = new Redis({
      host,
      port,
      ...(username ? { username } : {}),
      ...(password ? { password } : {}),
      ...(tls ? { tls } : {}),
    });

    this.redisClient.on('connect', () => {
      this.logger.log(`Connected to Redis at ${host}:${port}`);
    });

    this.redisClient.on('error', (err) => {
      this.logger.error(`Redis connection error: ${err.message}`, err.stack);
    });
  }

  onModuleDestroy() {
    void this.redisClient.quit();
  }

  get client(): Redis {
    return this.redisClient;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds) {
      await this.redisClient.set(key, value, 'EX', ttlSeconds);
    } else {
      await this.redisClient.set(key, value);
    }
  }

  async get(key: string): Promise<string | null> {
    return this.redisClient.get(key);
  }

  async getdel(key: string): Promise<string | null> {
    return this.redisClient.call('GETDEL', key) as Promise<string | null>;
  }

  async del(key: string): Promise<void> {
    await this.redisClient.del(key);
  }

  async rotateRefreshToken(
    userId: string,
    previousToken: string,
    nextToken: string,
    ttlSeconds: number,
  ): Promise<boolean> {
    const result = await this.redisClient.eval(
      "if redis.call('GET', KEYS[1]) == ARGV[1] then redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3]); return 1 else return 0 end",
      1,
      `refresh_token:${userId}`,
      previousToken,
      nextToken,
      String(ttlSeconds),
    );
    return result === 1;
  }

  async revokeUserSession(
    userId: string,
    revokedAt: string,
    accessTtlSeconds: number,
  ): Promise<void> {
    await this.redisClient.eval(
      "redis.call('DEL', KEYS[1]); redis.call('SET', KEYS[2], ARGV[1], 'EX', ARGV[2]); return 1",
      2,
      `refresh_token:${userId}`,
      `user_logout:${userId}`,
      revokedAt,
      String(accessTtlSeconds),
    );
  }

  async sadd(key: string, value: string): Promise<void> {
    await this.redisClient.sadd(key, value);
  }

  async srem(key: string, value: string): Promise<void> {
    await this.redisClient.srem(key, value);
  }

  async smembers(key: string): Promise<string[]> {
    return this.redisClient.smembers(key);
  }

  async incr(key: string): Promise<number> {
    return this.redisClient.incr(key);
  }

  async expire(key: string, seconds: number): Promise<number> {
    return this.redisClient.expire(key, seconds);
  }

  async setIfAbsent(
    key: string,
    value: string,
    ttlSeconds: number,
  ): Promise<boolean> {
    return (
      (await this.redisClient.set(key, value, 'EX', ttlSeconds, 'NX')) === 'OK'
    );
  }

  async incrementWithExpiry(key: string, ttlSeconds: number): Promise<number> {
    return this.redisClient.eval(
      "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]); end; return n",
      1,
      key,
      String(ttlSeconds),
    ) as Promise<number>;
  }
}
