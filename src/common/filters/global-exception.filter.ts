import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '../../../prisma/generated/client';
import { ThrottlerException } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { BaseException, IValidationError } from '../exceptions/base.exception';
import { ExceptionCode } from '../exceptions/codes.exception';
import { randomUUID } from 'crypto';
import { ErrorLogService } from '../../modules/admin/error-logs/error-log.service';
import { RequestWithContext } from '../interfaces/request-context.interface';

interface ErrorResponse {
  success: false;
  statusCode: number;
  message: string;
  error: string;
  path: string;
  method: string;
  timestamp: string;
  requestId: string;
  errors?: IValidationError[];
  errorDetails?: Record<string, unknown>;
  stack?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  constructor(private readonly errorLogService: ErrorLogService) {}

  async catch(exception: unknown, host: ArgumentsHost): Promise<void> {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithContext>();
    const requestId = request.requestId ?? randomUUID();
    response.setHeader('x-request-id', requestId);
    const errorResponse = this.buildErrorResponse(exception, request, requestId);

    const requestUser = isRecord(request.user) ? request.user : undefined;
    const userId =
      (typeof requestUser?.id === 'string' && requestUser.id) ||
      request.activityUserId;
    const visitorId = request.get('x-visitor-id');
    const validVisitorId =
      visitorId &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)
        ? visitorId
        : undefined;
    const stack = exception instanceof Error ? exception.stack : undefined;
    const validationErrors = errorResponse.errors?.map(({ field, message }) => ({
      field: this.redactSensitive(field),
      message: this.redactSensitive(message),
    }));
    const details: Prisma.InputJsonObject = {
      exceptionName: this.getErrorName(exception) || 'UnknownError',
      ...(exception instanceof Prisma.PrismaClientKnownRequestError && {
        prismaCode: exception.code,
      }),
      ...(validationErrors?.length && { validationErrors }),
    };

    try {
      await this.errorLogService.record({
        requestId,
        level: errorResponse.statusCode >= 500 ? 'ERROR' : 'WARN',
        statusCode: errorResponse.statusCode,
        errorCode: this.redactSensitive(errorResponse.error).slice(0, 100),
        errorType: this.redactSensitive(
          this.getErrorName(exception) || 'UnknownError',
        ).slice(0, 150),
        message: this.redactSensitive(errorResponse.message).slice(0, 2000),
        path: this.redactSensitive(request.path || '/').slice(0, 1000),
        method: (request.method || 'UNKNOWN').slice(0, 10),
        ...(userId && { userId }),
        ...(validVisitorId && { visitorId: validVisitorId }),
        ...(request.ip && { ipAddress: request.ip.slice(0, 64) }),
        ...(request.get('user-agent') && {
          userAgent: this.redactSensitive(request.get('user-agent')!).slice(
            0,
            500,
          ),
        }),
        ...(stack && { stack: this.redactSensitive(stack).slice(0, 20000) }),
        details,
      });
    } catch (logError) {
      this.logger.error(
        `Could not persist error log ${requestId}`,
        logError instanceof Error ? logError.stack : undefined,
      );
    }

    this.logError(errorResponse, exception);
    response.status(errorResponse.statusCode).json(errorResponse);
  }

  private buildErrorResponse(
    exception: unknown,
    request: Request,
    requestId: string,
  ): ErrorResponse {
    const timestamp = new Date().toISOString();
    const baseResponse: ErrorResponse = {
      success: false,
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      error: ExceptionCode.INTERNAL_ERROR,
      path: request?.path || 'unknown',
      method: request?.method || 'unknown',
      timestamp,
      requestId,
    };

    if (exception instanceof BaseException) {
      return this.handleBaseException(exception, baseResponse);
    }

    if (exception instanceof ThrottlerException) {
      return {
        ...baseResponse,
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: 'Too many requests. Please try again later',
        error: ExceptionCode.TOO_MANY_ATTEMPTS,
      };
    }

    if (exception instanceof HttpException) {
      return this.handleHttpException(exception, baseResponse);
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.handlePrismaError(exception, baseResponse);
    }

    const errorName = this.getErrorName(exception);
    if (errorName.startsWith('PrismaClient')) {
      return this.handleOtherPrismaError(exception, errorName, baseResponse);
    }

    if (isRecord(exception) && exception.code === 'ECONNREFUSED') {
      return {
        ...baseResponse,
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        message:
          'Database unavailable. Start PostgreSQL and verify DATABASE_URL.',
        error: ExceptionCode.SERVICE_UNAVAILABLE,
      };
    }

    if (exception instanceof Error) {
      return {
        ...baseResponse,
        ...(process.env.NODE_ENV === 'development' && {
          stack: exception.stack,
        }),
      };
    }

    return {
      ...baseResponse,
      error: 'UnexpectedError',
      ...(process.env.NODE_ENV === 'development' && {
        errorDetails: { value: String(exception) },
      }),
    };
  }

  private handleBaseException(
    exception: BaseException,
    baseResponse: ErrorResponse,
  ): ErrorResponse {
    const body = exception.getResponse();
    const details = isRecord(body) ? body : {};
    const errors = Array.isArray(details.errors)
      ? (details.errors as IValidationError[])
      : undefined;

    return {
      ...baseResponse,
      statusCode: exception.getStatus(),
      message: getString(details.message) ?? exception.message,
      error: getString(details.code) ?? exception.code,
      ...(errors?.length && { errors }),
      ...(isRecord(details.errorDetails) && {
        errorDetails: details.errorDetails,
      }),
    };
  }

  private handleHttpException(
    exception: HttpException,
    baseResponse: ErrorResponse,
  ): ErrorResponse {
    const body = exception.getResponse();

    if (typeof body === 'string') {
      return {
        ...baseResponse,
        statusCode: exception.getStatus(),
        message: body,
        error: exception.name || 'HTTP_ERROR',
      };
    }

    if (!isRecord(body)) {
      return {
        ...baseResponse,
        statusCode: exception.getStatus(),
        message: 'An error occurred',
        error: exception.name || 'HTTP_ERROR',
      };
    }

    const rawMessage = body.message;
    const validationMessages = Array.isArray(rawMessage)
      ? rawMessage.filter((item): item is string => typeof item === 'string')
      : undefined;
    const message =
      getString(rawMessage) ??
      validationMessages?.[0] ??
      getString(body.error) ??
      'An error occurred';
    const errors = Array.isArray(body.errors)
      ? (body.errors as IValidationError[])
      : undefined;
    const excludedKeys = new Set([
      'message',
      'error',
      'statusCode',
      'code',
      'errors',
    ]);
    const extraDetails = Object.fromEntries(
      Object.entries(body).filter(([key]) => !excludedKeys.has(key)),
    );

    return {
      ...baseResponse,
      statusCode: exception.getStatus(),
      message,
      error: getString(body.code) ?? getString(body.error) ?? 'HTTP_ERROR',
      ...(errors?.length && { errors }),
      ...(validationMessages?.length && {
        errorDetails: { validationErrors: validationMessages },
      }),
      ...(Object.keys(extraDetails).length > 0 && {
        errorDetails: extraDetails,
      }),
    };
  }

  private handlePrismaError(
    exception: Prisma.PrismaClientKnownRequestError,
    baseResponse: ErrorResponse,
  ): ErrorResponse {
    const prismaErrorMap: Record<
      string,
      { statusCode: number; message: string; error: string }
    > = {
      P2002: {
        statusCode: HttpStatus.CONFLICT,
        message: 'Resource already exists',
        error: ExceptionCode.ALREADY_EXISTS,
      },
      P2025: {
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Resource not found',
        error: ExceptionCode.NOT_FOUND,
      },
      P2003: {
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Invalid relation provided',
        error: ExceptionCode.INVALID_INPUT,
      },
      P2016: {
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Record not found',
        error: ExceptionCode.NOT_FOUND,
      },
      P2014: {
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Relation violation',
        error: ExceptionCode.INVALID_INPUT,
      },
    };
    const mapped = prismaErrorMap[exception.code] ?? {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Database error occurred',
      error: ExceptionCode.DATABASE_ERROR,
    };

    return { ...baseResponse, ...mapped };
  }

  private handleOtherPrismaError(
    exception: unknown,
    errorName: string,
    baseResponse: ErrorResponse,
  ): ErrorResponse {
    if (errorName === 'PrismaClientInitializationError') {
      return {
        ...baseResponse,
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Database initialization error',
        error: ExceptionCode.SERVICE_UNAVAILABLE,
      };
    }

    if (errorName === 'PrismaClientValidationError') {
      return {
        ...baseResponse,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Database validation error',
        error: ExceptionCode.INVALID_INPUT,
        ...(process.env.NODE_ENV === 'development' &&
          exception instanceof Error && {
            errorDetails: {
              message: this.sanitizePrismaError(exception.message),
            },
          }),
      };
    }

    if (errorName === 'PrismaClientUnknownRequestError') {
      return {
        ...baseResponse,
        message: 'Database connection error',
        error: ExceptionCode.DATABASE_ERROR,
      };
    }

    if (errorName === 'PrismaClientRustPanicError') {
      return {
        ...baseResponse,
        message: 'Database engine error',
        error: ExceptionCode.DATABASE_ERROR,
      };
    }

    return {
      ...baseResponse,
      message: 'Database error occurred',
      error: ExceptionCode.DATABASE_ERROR,
    };
  }

  private getErrorName(exception: unknown): string {
    if (typeof exception !== 'object' || exception === null) {
      return '';
    }
    const constructorName = (exception as { constructor?: { name?: unknown } })
      .constructor?.name;
    return getString(constructorName) ?? '';
  }

  private sanitizePrismaError(errorMessage: string): string {
    return errorMessage
      .replace(/Argument `[\w.]+`:/g, 'Argument:')
      .replace(
        /Invalid value provided\. Expected .+, provided .+\./g,
        'Invalid value provided.',
      )
      .replace(
        /Got invalid value .+ on prisma\.[\w.]+\./g,
        'Invalid value provided.',
      );
  }

  private redactSensitive(value: string): string {
    return value
      .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
      .replace(
        /(["']?(?:password|passwd|secret|token|accessToken|refreshToken|otp|code)["']?\s*[:=]\s*["']?)[^"',}\s]+/gi,
        '$1[REDACTED]',
      );
  }

  private logError(
    errorResponse: ErrorResponse,
    exception: unknown,
  ): void {
    const logMessage = `${errorResponse.method} ${errorResponse.path} - ${errorResponse.statusCode} ${errorResponse.message}`;

    if (errorResponse.statusCode >= 500) {
      this.logger.error(
        logMessage,
        exception instanceof Error ? exception.stack : undefined,
      );
    } else if (errorResponse.statusCode >= 400) {
      this.logger.warn(logMessage);
    } else {
      this.logger.log(logMessage);
    }
  }
}
