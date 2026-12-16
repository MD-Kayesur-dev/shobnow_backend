import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Prisma } from '../../../../prisma/generated/client';
import { Request, Response } from 'express';
import { Observable, from, of, throwError } from 'rxjs';
import { catchError, map, mergeMap } from 'rxjs/operators';
import { RequestWithContext } from '../../../common/interfaces/request-context.interface';
import { ActivityLogService } from './activity-log.service';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable()
export class ActivityLogInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ActivityLogInterceptor.name);

  constructor(private readonly activityLogService: ActivityLogService) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithContext>();
    const response = http.getResponse<Response>();
    const startedAt = Date.now();

    const isTemporaryGuestAssistantRequest =
      request.method === 'POST' &&
      /^\/api\/v1\/assistant\/(chat|transcribe)$/.test(request.path);
    if (!request.path.startsWith('/api/v1/') || isTemporaryGuestAssistantRequest) {
      return next.handle();
    }

    return next.handle().pipe(
      mergeMap((data) =>
        from(
          this.recordRequest(
            request,
            response.statusCode,
            Date.now() - startedAt,
          ),
        ).pipe(
          map(() => data),
          catchError((error: unknown) => {
            this.logPersistenceFailure(error, request.requestId);
            return of(data);
          }),
        ),
      ),
      catchError((requestError: unknown) =>
        from(
          this.recordRequest(
            request,
            this.getErrorStatus(requestError),
            Date.now() - startedAt,
          ),
        ).pipe(
          catchError((logError: unknown) => {
            this.logPersistenceFailure(logError, request.requestId);
            return of(null);
          }),
          mergeMap(() => throwError(() => requestError)),
        ),
      ),
    );
  }

  private async recordRequest(
    request: RequestWithContext,
    statusCode: number,
    durationMs: number,
  ): Promise<void> {
    const path = request.path || '/';
    const semanticAuthEventRoutes = [
      '/api/v1/auth/login',
      '/api/v1/auth/register',
      '/api/v1/auth/logout',
    ];
    if (
      statusCode < 400 &&
      (semanticAuthEventRoutes.includes(path) ||
        (request.method === 'DELETE' && path === '/api/v1/auth/me'))
    ) {
      return;
    }

    const segments = path.split('/').filter(Boolean);
    const isPageView =
      request.method === 'POST' && path === '/api/v1/activity/pageview';
    const pagePath = isPageView ? request.body?.pagePath : undefined;
    const safePagePath =
      typeof pagePath === 'string' && /^\/[^?#]*$/.test(pagePath)
        ? pagePath.slice(0, 1000)
        : undefined;
    const storedPath = safePagePath ?? path;
    const pageViewDescription =
      isPageView && typeof request.body?.description === 'string'
        ? request.body.description.trim().slice(0, 500)
        : undefined;
    const route = segments.slice(2);
    const resource =
      route[0] === 'admin' ? route[1] : route[0] || 'api';
    const params = isRecord(request.params) ? request.params : {};
    const resourceId =
      ['id', 'idOrSlug', 'requestId']
        .map((key) => params[key])
        .find((value): value is string => typeof value === 'string')
        ?.slice(0, 100);
    const requestUser = isRecord((request as any).user)
      ? (request as any).user
      : undefined;
    const userId =
      (typeof requestUser?.id === 'string' && requestUser.id) ||
      request.activityUserId;
    const visitorIdCandidate = isPageView
      ? request.body?.visitorId
      : request.get('x-visitor-id');
    const visitorId =
      typeof visitorIdCandidate === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        visitorIdCandidate,
      )
        ? visitorIdCandidate
        : undefined;
    const method = (request.method || 'UNKNOWN').slice(0, 10);
    const category = this.getCategory(path, isPageView);

    await this.activityLogService.record({
      ...(userId && { userId }),
      ...(request.deviceId && { deviceId: request.deviceId }),
      ...(visitorId && { visitorId }),
      ...(request.requestId && { requestId: request.requestId }),
      category,
      action: this.getAction(path, method, isPageView, request, statusCode),
      description:
        pageViewDescription || `${method} ${storedPath}`.slice(0, 1000),
      ...(resource && { resource: resource.slice(0, 150) }),
      ...(resourceId && { resourceId }),
      method,
      path: storedPath,
      statusCode,
      ...(request.ip && { ipAddress: request.ip.slice(0, 64) }),
      ...(request.get('user-agent') && {
        userAgent: request.get('user-agent')!.slice(0, 500),
      }),
      durationMs: Math.max(0, Math.round(durationMs)),
      metadata: this.buildMetadata(request, isPageView, safePagePath),
    });
  }

  private getCategory(path: string, isPageView: boolean): string {
    if (isPageView) return 'PAGE_VIEW';
    if (path.startsWith('/api/v1/auth/')) return 'AUTH';
    if (path.startsWith('/api/v1/admin/')) return 'ADMIN';
    return 'API';
  }

  private getAction(
    path: string,
    method: string,
    isPageView: boolean,
    request: RequestWithContext,
    statusCode: number,
  ): string {
    if (isPageView) return 'PAGE_VIEW';
    if (path.endsWith('/auth/verify-otp')) {
      if (request.body?.type === 'LOGIN') {
        return statusCode < 400 ? 'LOGIN_SUCCESS' : 'LOGIN_OTP_FAILED';
      }
      if (request.body?.type === 'ACCOUNT_VERIFY' && statusCode < 400) {
        return 'ACCOUNT_VERIFIED';
      }
    }
    if (path.endsWith('/auth/login')) return 'LOGIN_ATTEMPT';
    if (path.endsWith('/auth/register')) return 'REGISTER_ATTEMPT';
    if (path.endsWith('/auth/logout')) return 'LOGOUT';
    if (path.endsWith('/auth/refresh-token')) return 'TOKEN_REFRESH';
    if (path.endsWith('/auth/send-otp')) return 'OTP_SEND';
    if (path.endsWith('/auth/resend-otp')) return 'OTP_RESEND';
    if (path.endsWith('/auth/verify-otp')) return 'OTP_VERIFY';
    if (path.endsWith('/auth/forgot-password')) return 'PASSWORD_RESET_REQUEST';
    if (path.endsWith('/auth/reset-password')) return 'PASSWORD_RESET';
    if (path.endsWith('/auth/change-password')) return 'PASSWORD_CHANGE';

    const methodActions: Record<string, string> = {
      GET: 'READ',
      HEAD: 'READ',
      POST: 'CREATE',
      PUT: 'UPDATE',
      PATCH: 'UPDATE',
      DELETE: 'DELETE',
    };
    return methodActions[method] ?? `HTTP_${method}`;
  }

  private buildMetadata(
    request: Request,
    isPageView: boolean,
    pagePath?: string,
  ): Prisma.InputJsonObject {
    if (isPageView && pagePath) return { pageViewPath: pagePath };

    const queryKeys = Object.keys(request.query)
      .slice(0, 25)
      .map((key) => key.slice(0, 50));
    return queryKeys.length ? { queryKeys } : {};
  }

  private getErrorStatus(error: unknown): number {
    if (isRecord(error) && typeof error.getStatus === 'function') {
      try {
        const status = error.getStatus();
        if (typeof status === 'number') return status;
      } catch {
        return 500;
      }
    }
    return 500;
  }

  private logPersistenceFailure(error: unknown, requestId?: string): void {
    this.logger.error(
      `Could not persist activity log${requestId ? ` for ${requestId}` : ''}`,
      error instanceof Error ? error.stack : undefined,
    );
  }
}
