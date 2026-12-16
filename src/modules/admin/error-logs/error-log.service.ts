import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../prisma/generated/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { getPagination } from '../../../common/dto/pagination-query.dto';
import { ResponseHelper } from '../../../common/helpers/response.helper';
import { NotFoundException } from '../../../common/exceptions/business.exception';
import { QueryErrorLogDto } from './dto/query-error-log.dto';

export interface ErrorLogRecord {
  requestId: string;
  level: 'WARN' | 'ERROR';
  statusCode: number;
  errorCode: string;
  errorType: string;
  message: string;
  path: string;
  method: string;
  userId?: string;
  visitorId?: string;
  ipAddress?: string;
  userAgent?: string;
  stack?: string;
  details?: Prisma.InputJsonValue;
}

@Injectable()
export class ErrorLogService {
  constructor(private readonly prisma: PrismaService) {}

  async record(record: ErrorLogRecord): Promise<void> {
    await this.prisma.errorLog.create({ data: record });
  }

  async findAll(query: QueryErrorLogDto) {
    const { page, limit, skip } = getPagination(query);
    const where: Prisma.ErrorLogWhereInput = {};

    if (query.statusCode !== undefined) where.statusCode = query.statusCode;
    if (query.level) where.level = query.level;
    if (query.method) where.method = query.method;
    if (query.path) {
      where.path = { contains: query.path, mode: 'insensitive' };
    }
    if (query.userId) where.userId = query.userId;
    if (query.visitorId) where.visitorId = query.visitorId;
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }
    if (query.search) {
      where.OR = [
        { requestId: { contains: query.search, mode: 'insensitive' } },
        { visitorId: { contains: query.search, mode: 'insensitive' } },
        { errorCode: { contains: query.search, mode: 'insensitive' } },
        { errorType: { contains: query.search, mode: 'insensitive' } },
        { message: { contains: query.search, mode: 'insensitive' } },
        { path: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [logs, total] = await this.prisma.$transaction([
      this.prisma.errorLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          requestId: true,
          level: true,
          statusCode: true,
          errorCode: true,
          errorType: true,
          message: true,
          path: true,
          method: true,
          userId: true,
          visitorId: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
        },
      }),
      this.prisma.errorLog.count({ where }),
    ]);

    return ResponseHelper.paginated(
      logs,
      ResponseHelper.buildPaginationMeta(total, page, limit),
      'Error logs retrieved successfully',
    );
  }

  async findByRequestId(requestId: string) {
    const log = await this.prisma.errorLog.findUnique({
      where: { requestId },
    });
    if (!log) throw new NotFoundException('Error log');

    return ResponseHelper.success(log, 'Error log retrieved successfully');
  }
}
