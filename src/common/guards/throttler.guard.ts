import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { TooManyAttemptsException } from '../exceptions/business.exception';

@Injectable()
export class CustomThrottlerGuard extends ThrottlerGuard {
  protected async throwThrottlingException(
    context: ExecutionContext,
    throttlerLimitDetail: any,
  ): Promise<void> {
    // `timeToExpire` is the rolling hit-window expiry, not the lockout expiry.
    // Use the actual block countdown or users can be told to retry too early.
    const secondsLeft = throttlerLimitDetail?.timeToBlockExpire;
    const minutesLeft = secondsLeft ? Math.ceil(secondsLeft / 60) : undefined;
    throw new TooManyAttemptsException(minutesLeft);
  }

  protected getTracker(req: Record<string, any>): Promise<string> {
    const ip =
      req.ip ??
      req.connection?.remoteAddress ??
      req.socket?.remoteAddress ??
      'unknown';
    return Promise.resolve(ip);
  }
}
