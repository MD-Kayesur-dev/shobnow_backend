import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Request } from 'express';
import { Reflector } from '@nestjs/core';
import { BaseException } from '../exceptions/base.exception';
import { ExceptionCode } from '../exceptions/codes.exception';
import { IpBlockService } from '../ip-blocks/ip-block.service';
import { normalizeIpAddress } from '../ip-blocks/ip.util';

@Injectable()
export class BlockedIpGuard implements CanActivate {
  private readonly logger = new Logger(BlockedIpGuard.name);

  constructor(
    private readonly ipBlockService: IpBlockService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const skipIpBlockCheck = this.reflector.getAllAndOverride<boolean>(
      'skipIpBlockCheck',
      [context.getHandler(), context.getClass()],
    );
    if (skipIpBlockCheck) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const ip = normalizeIpAddress(request.ip ?? request.socket.remoteAddress);

    if (ip && await this.ipBlockService.isBlocked(ip)) {
      this.logger.warn(`Blocked request from IP ${ip}`);
      throw new BaseException(
        ExceptionCode.IP_BLOCKED,
        'Access denied',
        HttpStatus.FORBIDDEN,
      );
    }

    return true;
  }
}
