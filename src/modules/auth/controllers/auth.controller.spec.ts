import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { UserStatus } from '../../../../prisma/generated/client';
import { ValidationException } from '../../../common/exceptions';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../../../common/interceptors/response.interceptor';
import { PrismaService } from '../../../prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';
import { StorageService } from '../../../shared/storage/storage.service';
import { AuthController } from './auth.controller';
import { AuthService } from '../services/auth.service';
import { OtpService } from '../services/otp.service';

jest.mock('../../../shared/notifications/notification.service', () => ({
  NotificationService: class NotificationService {},
}));

describe('AuthController PATCH /api/v1/auth/me', () => {
  let app: INestApplication;
  let currentAuthUser: { id: string; role: 'USER' | 'ADMIN' };
  let imgbbApiKey: string | undefined;
  let prismaUserUpdate: jest.Mock;
  let fetchSpy: jest.SpyInstance;

  beforeAll(async () => {
    currentAuthUser = { id: 'user-1', role: 'USER' };
    imgbbApiKey = 'test-imgbb-key';

    prismaUserUpdate = jest.fn(async ({ where, data }) => ({
      id: where.id,
      name: data.name ?? (currentAuthUser.role === 'ADMIN' ? 'Admin User' : 'Regular User'),
      email: currentAuthUser.role === 'ADMIN' ? 'admin@shobnow.com' : 'user@shobnow.com',
      avatar: data.avatar !== undefined ? data.avatar : null,
      phoneNumber: data.phoneNumber !== undefined ? data.phoneNumber : null,
      role: currentAuthUser.role,
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      lastLoginAt: new Date('2026-12-10T10:00:00.000Z'),
    }));

    const configServiceMock = {
      get: jest.fn((key: string) => {
        if (key === 'IMGBB_API_KEY') return imgbbApiKey;
        return undefined;
      }),
      getOrThrow: jest.fn((key: string) => {
        if (key === 'storage.root') return './uploads';
        if (key === 'storage.publicPath') return '/uploads';
        if (key === 'storage.allowedMimeTypes') {
          return ['image/jpeg', 'image/png', 'image/webp'];
        }
        throw new Error(`Unexpected config key: ${key}`);
      }),
    } as unknown as ConfigService;

    const storageService = new StorageService(configServiceMock);
    const prismaMock = {
      user: { update: prismaUserUpdate },
    } as unknown as PrismaService;
    const authService = new AuthService(
      prismaMock,
      {} as JwtService,
      configServiceMock,
      {} as OtpService,
      { emitAsync: jest.fn().mockResolvedValue([]) } as unknown as EventEmitter2,
      {} as RedisService,
      storageService,
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest();
          req.user = currentAuthUser;
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalInterceptors(new ResponseInterceptor(app.get(Reflector)));
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
        exceptionFactory: (errors) => {
          const validationErrors = errors.map((error) => ({
            field: error.property,
            message: Object.values(error.constraints ?? {})[0] ?? 'Invalid value',
            value: error.value,
          }));
          return new ValidationException(validationErrors);
        },
      }),
    );
    await app.init();
  });

  beforeEach(() => {
    imgbbApiKey = 'test-imgbb-key';
    prismaUserUpdate.mockClear();
    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          url: 'https://i.ibb.co/demo/uploaded-url.png',
          display_url: 'https://i.ibb.co/demo/uploaded-display.png',
        },
      }),
    } as Response);
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows a regular USER to update name, phoneNumber, and upload avatar to ImgBB', async () => {
    currentAuthUser = { id: 'user-1', role: 'USER' };
    const res = await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .field('name', 'Anika Rahman')
      .field('phoneNumber', '+8801712345678')
      .attach('avatar', Buffer.from('fake-png-bytes'), {
        filename: 'profile.png',
        contentType: 'image/png',
      });

    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.imgbb.com/1/upload',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(res.body).toMatchObject({
      success: true,
      statusCode: 200,
      message: 'Profile updated successfully',
      path: '/api/v1/auth/me',
      data: {
        id: 'user-1',
        name: 'Anika Rahman',
        email: 'user@shobnow.com',
        avatar: 'https://i.ibb.co/demo/uploaded-display.png',
        phoneNumber: '+8801712345678',
        role: 'USER',
        status: 'ACTIVE',
      },
    });
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('allows an ADMIN to update name, phoneNumber, and upload avatar to ImgBB', async () => {
    currentAuthUser = { id: 'admin-1', role: 'ADMIN' };
    const res = await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .field('name', 'Tariqul Admin')
      .field('phoneNumber', '+8801811223344')
      .attach('avatar', Buffer.from('fake-jpg-bytes'), {
        filename: 'admin.jpg',
        contentType: 'image/jpeg',
      });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      statusCode: 200,
      message: 'Profile updated successfully',
      path: '/api/v1/auth/me',
      data: {
        id: 'admin-1',
        name: 'Tariqul Admin',
        email: 'admin@shobnow.com',
        avatar: 'https://i.ibb.co/demo/uploaded-display.png',
        phoneNumber: '+8801811223344',
        role: 'ADMIN',
        status: 'ACTIVE',
      },
    });
  });

  it('allows clearing phoneNumber and removing avatar via multipart form fields', async () => {
    currentAuthUser = { id: 'user-1', role: 'USER' };
    const res = await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .field('name', 'Anika Only')
      .field('phoneNumber', '')
      .field('removeAvatar', 'true');

    expect(res.status).toBe(200);
    expect(prismaUserUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: {
          name: 'Anika Only',
          phoneNumber: null,
          avatar: null,
        },
      }),
    );
    expect(res.body.data.avatar).toBeNull();
    expect(res.body.data.phoneNumber).toBeNull();
  });

  it('returns 503 if IMGBB_API_KEY is missing when uploading a file', async () => {
    imgbbApiKey = '';
    currentAuthUser = { id: 'user-1', role: 'USER' };
    const res = await request(app.getHttpServer())
      .patch('/api/v1/auth/me')
      .field('name', 'Anika Rahman')
      .attach('avatar', Buffer.from('fake-png-bytes'), {
        filename: 'profile.png',
        contentType: 'image/png',
      });

    expect(res.status).toBe(503);
    expect(res.body.message).toContain('IMGBB_API_KEY');
  });
});
