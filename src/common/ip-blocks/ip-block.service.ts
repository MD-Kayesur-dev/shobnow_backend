import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../shared/redis/redis.service';
import { ResponseHelper } from '../helpers/response.helper';
import { normalizeIpAddress } from './ip.util';

@Injectable()
export class IpBlockService {
  private readonly logger = new Logger(IpBlockService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async isBlocked(ipValue?: string | null): Promise<boolean> {
    const ipAddress = normalizeIpAddress(ipValue);
    if (!ipAddress) return false;
    const cacheKey = this.cacheKey(ipAddress);

    try {
      const cached = await this.redis.get(cacheKey);
      if (cached !== null) return cached === '1';
    } catch (error) {
      this.logger.warn('IP block cache unavailable; checking the database');
    }

    const now = new Date();
    const record = await this.prisma.ipBlock.findUnique({ where: { ipAddress } });
    const blocked = Boolean(
      record?.isActive && (!record.expiresAt || record.expiresAt > now),
    );
    const ttl = blocked && record?.expiresAt
      ? Math.max(1, Math.ceil((record.expiresAt.getTime() - now.getTime()) / 1000))
      : blocked
        ? undefined
        : 10;
    try {
      await this.redis.set(cacheKey, blocked ? '1' : '0', ttl);
    } catch {
      this.logger.warn('Could not cache IP block status');
    }
    return blocked;
  }

  async block(
    ipValue: string,
    reasonValue: string,
    expiresAtValue: string | undefined,
    adminUserId: string,
    adminIpValue?: string,
  ) {
    const ipAddress = normalizeIpAddress(ipValue);
    if (!ipAddress) throw new BadRequestException('A valid IPv4 or IPv6 address is required');
    if (normalizeIpAddress(adminIpValue) === ipAddress) {
      throw new ConflictException('You cannot block the IP address you are using for this request');
    }

    const reason = reasonValue.trim();
    if (!reason) throw new BadRequestException('A reason is required for an IP block');
    const expiresAt = expiresAtValue ? new Date(expiresAtValue) : null;
    if (expiresAt && (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date())) {
      throw new BadRequestException('The expiration time must be in the future');
    }

    const record = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.ipBlock.upsert({
        where: { ipAddress },
        create: {
          ipAddress,
          reason,
          expiresAt,
          blockedById: adminUserId,
          isActive: true,
          blockedAt: new Date(),
          unblockedAt: null,
        },
        update: {
          reason,
          expiresAt,
          blockedById: adminUserId,
          isActive: true,
          blockedAt: new Date(),
          unblockedAt: null,
        },
      });
      await tx.ipBlockEvent.create({
        data: { ipAddress, action: 'BLOCK', reason, adminUserId },
      });
      return saved;
    });

    await this.cacheState(ipAddress, true, expiresAt);
    return ResponseHelper.success(record, 'IP address blocked');
  }

  async unblock(id: string, adminUserId: string) {
    const record = await this.prisma.ipBlock.findUnique({ where: { id } });
    if (!record) throw new NotFoundException('IP block');
    if (!record.isActive) throw new ConflictException('This IP address is already unblocked');

    await this.prisma.$transaction([
      this.prisma.ipBlock.update({
        where: { id },
        data: { isActive: false, unblockedAt: new Date() },
      }),
      this.prisma.ipBlockEvent.create({
        data: { ipAddress: record.ipAddress, action: 'UNBLOCK', reason: record.reason, adminUserId },
      }),
    ]);
    await this.cacheState(record.ipAddress, false);
    return ResponseHelper.success(null, 'IP address unblocked');
  }

  async findAll(includeInactive: boolean) {
    const records = await this.prisma.ipBlock.findMany({
      where: includeInactive ? undefined : {
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      orderBy: { blockedAt: 'desc' },
      take: 500,
    });
    return ResponseHelper.success(records, 'IP blocks retrieved');
  }

  async findEvents(id: string) {
    const record = await this.prisma.ipBlock.findUnique({ where: { id } });
    if (!record) throw new NotFoundException('IP block');
    const events = await this.prisma.ipBlockEvent.findMany({
      where: { ipAddress: record.ipAddress },
      orderBy: { createdAt: 'desc' },
      include: { admin: { select: { id: true, name: true, email: true } } },
    });
    return ResponseHelper.success(events, 'IP block history retrieved');
  }

  private async cacheState(ipAddress: string, blocked: boolean, expiresAt?: Date | null) {
    const ttl = blocked && expiresAt
      ? Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 1000))
      : blocked
        ? undefined
        : 10;
    try {
      await this.redis.set(this.cacheKey(ipAddress), blocked ? '1' : '0', ttl);
    } catch {
      this.logger.warn('IP block was saved but its Redis cache could not be updated');
    }
  }

  private cacheKey(ipAddress: string) {
    return `ip_block_status:${ipAddress}`;
  }
}
