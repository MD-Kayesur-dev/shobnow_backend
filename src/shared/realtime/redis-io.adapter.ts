import { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import { Server, ServerOptions } from 'socket.io';

export class RedisIoAdapter extends IoAdapter {
  private adapterConstructor?: ReturnType<typeof createAdapter>;
  private publisher?: Redis;
  private subscriber?: Redis;

  constructor(app: INestApplication) {
    super(app);
  }

  async connectToRedis(
    host: string,
    port: number,
    options?: {
      username?: string;
      password?: string;
      tls?: Record<string, unknown>;
    },
  ): Promise<void> {
    const redisOptions = {
      host,
      port,
      ...(options?.username ? { username: options.username } : {}),
      ...(options?.password ? { password: options.password } : {}),
      ...(options?.tls ? { tls: options.tls } : {}),
      lazyConnect: true,
    };
    this.publisher = new Redis(redisOptions);
    this.subscriber = new Redis(redisOptions);
    this.publisher.on('error', (err) => {
      // suppress unhandled error event on adapter client
    });
    this.subscriber.on('error', (err) => {
      // suppress unhandled error event on adapter client
    });
    await Promise.all([this.publisher.connect(), this.subscriber.connect()]);
    this.adapterConstructor = createAdapter(this.publisher, this.subscriber);
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, options) as Server;
    if (this.adapterConstructor) server.adapter(this.adapterConstructor);
    return server;
  }

  async dispose(): Promise<void> {
    await super.dispose();
    await Promise.allSettled([
      this.publisher?.quit(),
      this.subscriber?.quit(),
    ]);
  }
}
