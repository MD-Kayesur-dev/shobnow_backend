import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsString,
  IsEmail,
  IsOptional,
  validateSync,
} from 'class-validator';

enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

export class EnvironmentVariables {
  @IsEnum(Environment)
  @IsOptional()
  NODE_ENV: Environment;

  @IsNumber()
  @IsOptional()
  PORT: number;

  @IsString()
  @IsOptional()
  LOCAL_TEST_LOGIN_ENABLED: string;

  @IsNumber()
  @IsOptional()
  TRUST_PROXY_HOPS: number;

  @IsString()
  DATABASE_URL: string;

  @IsString()
  @IsOptional()
  REDIS_URL: string;

  @IsString()
  @IsOptional()
  REDIS_HOST: string;

  @IsNumber()
  @IsOptional()
  REDIS_PORT: number;

  @IsNumber()
  @IsOptional()
  REDIS_HOST_PORT: number;

  @IsString()
  @IsOptional()
  REDIS_USERNAME: string;

  @IsString()
  @IsOptional()
  REDIS_PASSWORD: string;

  @IsString()
  @IsOptional()
  REDIS_TLS: string;

  @IsEmail()
  ADMIN_EMAIL: string;

  @IsString()
  ADMIN_PASSWORD: string;

  @IsString()
  JWT_ACCESS_SECRET: string;

  @IsString()
  JWT_REFRESH_SECRET: string;

  @IsString()
  @IsOptional()
  ACCESS_TOKEN_EXPIRES_IN: string;

  @IsString()
  @IsOptional()
  REFRESH_TOKEN_EXPIRES_IN: string;

  @IsNumber()
  @IsOptional()
  BCRYPT_SALT_ROUNDS: number;

  @IsEmail()
  @IsOptional()
  GMAIL_USER: string;

  @IsString()
  @IsOptional()
  GMAIL_APP_PASSWORD: string;

  @IsEmail()
  @IsOptional()
  NOTIFICATION_EMAIL: string;

  @IsString()
  @IsOptional()
  SMTP_HOST: string;

  @IsNumber()
  @IsOptional()
  SMTP_PORT: number;

  @IsString()
  @IsOptional()
  SMTP_SECURE: string;

  @IsString()
  @IsOptional()
  SMTP_USER: string;

  @IsString()
  @IsOptional()
  SMTP_PASS: string;

  @IsString()
  @IsOptional()
  SMTP_FROM: string;

  @IsString()
  OTP_HASH_SECRET: string;

  @IsString()
  OTP_EMAIL_ENCRYPTION_KEY: string;

  @IsString()
  @IsOptional()
  SUPPORT_PHONE: string;

  @IsString()
  @IsOptional()
  PAYMENT_BKASH_NUMBER: string;

  @IsString()
  @IsOptional()
  PAYMENT_NAGAD_NUMBER: string;

  @IsString()
  @IsOptional()
  PAYMENT_ROCKET_NUMBER: string;

  @IsString()
  @IsOptional()
  PAYMENT_BANK_DETAILS: string;

  @IsString()
  @IsOptional()
  IMGBB_API_KEY: string;
}

export function validate(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    throw new Error(errors.toString());
  }

  const hasGmail = Boolean(config.GMAIL_USER && config.GMAIL_APP_PASSWORD);
  const hasSmtp = Boolean(
    config.SMTP_HOST && config.SMTP_USER && config.SMTP_PASS,
  );
  if (!hasGmail && !hasSmtp) {
    throw new Error(
      'Configure GMAIL_USER/GMAIL_APP_PASSWORD or SMTP_HOST/SMTP_USER/SMTP_PASS',
    );
  }

  for (const key of ['OTP_HASH_SECRET', 'OTP_EMAIL_ENCRYPTION_KEY']) {
    if (typeof config[key] !== 'string' || config[key].length < 32) {
      throw new Error(`${key} must contain at least 32 characters`);
    }
  }

  return validatedConfig;
}
