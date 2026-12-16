import { NestFactory, Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { ValidationPipe } from '@nestjs/common';
import { ValidationException } from './common/exceptions';
import { join } from 'path';
import { ErrorLogService } from './modules/admin/error-logs/error-log.service';
import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { RequestWithContext } from './common/interfaces/request-context.interface';
import { ActivityLogService } from './modules/admin/activity-logs/activity-log.service';
import { ActivityLogInterceptor } from './modules/admin/activity-logs/activity-log.interceptor';
import { DeviceIdentityService } from './common/device-identity/device-identity.service';
import { ConfigService } from '@nestjs/config';
import { RedisIoAdapter } from './shared/realtime/redis-io.adapter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get(ConfigService);
  const redisIoAdapter = new RedisIoAdapter(app);
  await redisIoAdapter.connectToRedis(
    configService.getOrThrow<string>('redis.host'),
    configService.getOrThrow<number>('redis.port'),
    {
      username: configService.get<string>('redis.username'),
      password: configService.get<string>('redis.password'),
      tls: configService.get<Record<string, unknown>>('redis.tls'),
    },
  );
  // IoAdapter is compatible at runtime; Nest minor versions may expose
  // incompatible internal handler-array declarations in their type files.
  app.useWebSocketAdapter(
    redisIoAdapter as unknown as Parameters<typeof app.useWebSocketAdapter>[0],
  );

  // Set the number of trusted reverse proxies before reading request IPs.
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 0));

  app.use((request: Request, response: Response, next: NextFunction) => {
    const requestId = randomUUID();
    (request as RequestWithContext).requestId = requestId;
    response.setHeader('x-request-id', requestId);
    next();
  });

  const deviceIdentityService = app.get(DeviceIdentityService);
  app.use(deviceIdentityService.middleware.bind(deviceIdentityService));

  const uploadRoot = process.env.UPLOAD_DIR || join(process.cwd(), 'uploads');
  app.useStaticAssets(uploadRoot, { prefix: '/uploads' });

  // Allow cookies only from configured application origins.
  const port = process.env.PORT ?? '3000';
  const allowedOrigins = [
    ...(process.env.CORS_ORIGINS ?? '').split(','),
    process.env.FRONTEND_URL ?? 'http://localhost:3001',
    process.env.API_ORIGIN ?? `http://localhost:${port}`,
  ].map((origin) => origin.trim()).filter(Boolean);
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
  });

  // Global prefix
  app.setGlobalPrefix('api/v1');

  // Global filters
  app.useGlobalFilters(new GlobalExceptionFilter(app.get(ErrorLogService)));

  // Global interceptors
  const reflector = app.get(Reflector);
  app.useGlobalInterceptors(
    new ActivityLogInterceptor(app.get(ActivityLogService)),
    new ResponseInterceptor(reflector),
  );

  // Global pipes
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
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

  // Swagger setup
  const config = new DocumentBuilder()
    .setTitle('Backend API')
    .setDescription('The API description')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config, {
    ignoreGlobalPrefix: false,
  });
  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  // Start the server
  const PORT = process.env.PORT ?? 3000;
  await app.listen(PORT, '0.0.0.0');
  console.log(`Server running on PORT ${PORT}`);
  console.log(`API Base URL: http://localhost:${PORT}/api/v1`);
  console.log(`API documentation: http://localhost:${PORT}/docs`);
}

void bootstrap();
