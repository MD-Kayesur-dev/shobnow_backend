import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../prisma/generated/client';
import { NotFoundException } from '../../../common/exceptions/business.exception';
import { getPagination } from '../../../common/dto/pagination-query.dto';
import { ResponseHelper } from '../../../common/helpers/response.helper';
import { PrismaService } from '../../../prisma/prisma.service';
import { QueryActivityLogDto } from './dto/query-activity-log.dto';

export interface ActivityLogRecord {
  userId?: string;
  deviceId?: string;
  visitorId?: string;
  requestId?: string;
  category: string;
  action: string;
  description?: string;
  resource?: string;
  resourceId?: string;
  method?: string;
  path: string;
  statusCode?: number;
  ipAddress?: string;
  userAgent?: string;
  durationMs?: number;
  metadata?: Prisma.InputJsonValue;
}

@Injectable()
export class ActivityLogService {
  constructor(private readonly prisma: PrismaService) {}

  async record(record: ActivityLogRecord): Promise<void> {
    await this.prisma.activityLog.create({ data: record });
  }

  async findAll(query: QueryActivityLogDto) {
    const { page, limit, skip } = getPagination(query);
    const where: Prisma.ActivityLogWhereInput = {};

    if (query.requestId) where.requestId = query.requestId;
    if (query.userId) where.userId = query.userId;
    if (query.resourceId) where.resourceId = query.resourceId;
    if (query.deviceId) where.deviceId = query.deviceId;
    if (query.visitorId) where.visitorId = query.visitorId;
    if (query.category) where.category = query.category;
    if (query.action) where.action = query.action;
    if (query.method) where.method = query.method;
    if (query.statusCode !== undefined) where.statusCode = query.statusCode;
    if (query.ipAddress) where.ipAddress = query.ipAddress;
    if (query.path) {
      where.path = { contains: query.path, mode: 'insensitive' };
    }
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }
    if (query.search) {
      where.OR = [
        { action: { contains: query.search, mode: 'insensitive' } },
        { category: { contains: query.search, mode: 'insensitive' } },
        { resource: { contains: query.search, mode: 'insensitive' } },
        { path: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
        { userId: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [logs, total] = await this.prisma.$transaction([
      this.prisma.activityLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          userId: true,
          deviceId: true,
          visitorId: true,
          requestId: true,
          category: true,
          action: true,
          description: true,
          resource: true,
          resourceId: true,
          method: true,
          path: true,
          statusCode: true,
          ipAddress: true,
          userAgent: true,
          durationMs: true,
          createdAt: true,
          user: {
            select: { id: true, name: true, email: true, role: true },
          },
        },
      }),
      this.prisma.activityLog.count({ where }),
    ]);

    return ResponseHelper.paginated(
      logs,
      ResponseHelper.buildPaginationMeta(total, page, limit),
      'Activity logs retrieved successfully',
    );
  }

  async findOne(id: string) {
    const log = await this.prisma.activityLog.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });
    if (!log) throw new NotFoundException('Activity log');

    return ResponseHelper.success(log, 'Activity log retrieved successfully');
  }
}
