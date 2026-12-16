import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ActivityLogService } from './activity-log.service';

interface AuthActivityEvent {
  type: string;
  metadata?: Record<string, unknown>;
  context?: {
    requestId?: string;
    deviceId?: string;
    ipAddress?: string;
    userAgent?: string;
    method?: string;
    path?: string;
  };
}

@Injectable()
export class ActivityLogListener {
  private readonly logger = new Logger(ActivityLogListener.name);

  constructor(private readonly activityLogService: ActivityLogService) {}

  @OnEvent('activity.log')
  async recordAuthActivity(event: AuthActivityEvent): Promise<void> {
    const userId = event.metadata?.userId;
    if (typeof userId !== 'string') return;

    try {
      await this.activityLogService.record({
        userId,
        category: 'AUTH',
        action: event.type.slice(0, 100),
        description: event.type.replace(/_/g, ' ').toLowerCase(),
        resource: 'auth',
        method: event.context?.method?.slice(0, 10),
        path: event.context?.path?.slice(0, 1000) ?? '/api/v1/auth',
        requestId: event.context?.requestId?.slice(0, 64),
        deviceId: event.context?.deviceId,
        ipAddress: event.context?.ipAddress?.slice(0, 64),
        userAgent: event.context?.userAgent?.slice(0, 500),
        metadata: { source: 'auth-service' },
      });
    } catch (error) {
      this.logger.error(
        `Could not persist auth activity ${event.type}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
