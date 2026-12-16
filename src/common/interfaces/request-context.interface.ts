import { Request } from 'express';

export interface RequestWithContext extends Request {
  requestId?: string;
  deviceId?: string;
  /** Set when an unauthenticated auth request resolves to an account. */
  activityUserId?: string;
}
