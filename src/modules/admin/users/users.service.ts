import { Injectable } from '@nestjs/common';
import { Prisma, UserRole, UserStatus } from '../../../../prisma/generated/client';
import { getPagination } from '../../../common/dto/pagination-query.dto';
import { NotFoundException } from '../../../common/exceptions/business.exception';
import { ResponseHelper } from '../../../common/helpers/response.helper';
import { PrismaService } from '../../../prisma/prisma.service';
import { QueryUserDto } from './dto/query-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const safeUserSelect = {
  id: true,
  name: true,
  email: true,
  avatar: true,
  phoneNumber: true,
  role: true,
  status: true,
  emailVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
  lastLoginAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryUserDto) {
    const { page, limit, skip } = getPagination(query);
    const where: Prisma.UserWhereInput = { role: { not: UserRole.ADMIN } };
    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phoneNumber: { contains: search, mode: 'insensitive' } },
        { id: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (query.status) where.status = query.status;

    const baseWhere: Prisma.UserWhereInput = { role: { not: UserRole.ADMIN } };
    const [users, total, totalUsers, active, inactive, pending] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          ...safeUserSelect,
          _count: { select: { orders: true, wishlistItems: true, activityLogs: true, errorLogs: true } },
        },
      }),
      this.prisma.user.count({ where }),
      this.prisma.user.count({ where: baseWhere }),
      this.prisma.user.count({ where: { ...baseWhere, status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { ...baseWhere, status: { in: [UserStatus.INACTIVE, UserStatus.BLOCK, UserStatus.SUSPEND] } } }),
      this.prisma.user.count({ where: { ...baseWhere, status: UserStatus.PENDING_VERIFICATION } }),
    ]);

    const response = ResponseHelper.paginated(
      users,
      ResponseHelper.buildPaginationMeta(total, page, limit),
      'Users retrieved successfully',
    );
    return {
      ...response,
      // Keep summary inside meta so the global response interceptor preserves it.
      meta: {
        ...response.meta,
        summary: { total: totalUsers, active, inactive, pendingVerification: pending },
      },
    };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, role: { not: UserRole.ADMIN } },
      select: {
        ...safeUserSelect,
        _count: { select: { orders: true, wishlistItems: true, activityLogs: true, errorLogs: true, devices: true, savedLooks: true, tryOnSessions: true, cosmeticChatSessions: true } },
        orders: {
          take: 10,
          orderBy: { createdAt: 'desc' },
          select: { id: true, orderNumber: true, status: true, paymentStatus: true, total: true, currencyCode: true, createdAt: true },
        },
        activityLogs: {
          take: 15,
          orderBy: { createdAt: 'desc' },
          select: { id: true, visitorId: true, deviceId: true, requestId: true, category: true, action: true, description: true, path: true, method: true, statusCode: true, ipAddress: true, userAgent: true, createdAt: true },
        },
        errorLogs: {
          take: 15,
          orderBy: { createdAt: 'desc' },
          select: { id: true, requestId: true, level: true, statusCode: true, errorCode: true, errorType: true, message: true, path: true, method: true, visitorId: true, ipAddress: true, userAgent: true, createdAt: true },
        },
        devices: {
          take: 10,
          orderBy: { lastLinkedAt: 'desc' },
          select: { firstLinkedAt: true, lastLinkedAt: true, device: { select: { id: true, firstSeenAt: true, lastSeenAt: true, lastIpAddress: true, lastUserAgent: true } } },
        },
      },
    });
    if (!user) throw new NotFoundException('User');

    const orderTotals = await this.prisma.order.aggregate({
      where: { userId: id },
      _sum: { total: true },
      _count: { _all: true },
    });
    return ResponseHelper.success({
      ...user,
      orderSummary: { count: orderTotals._count._all, totalSpent: orderTotals._sum.total?.toString() ?? '0' },
    }, 'User details retrieved successfully');
  }

  async update(id: string, dto: UpdateUserDto) {
    const existing = await this.prisma.user.findFirst({ where: { id, role: { not: UserRole.ADMIN } }, select: { id: true } });
    if (!existing) throw new NotFoundException('User');

    const user = await this.prisma.user.update({ where: { id }, data: dto, select: safeUserSelect });
    return ResponseHelper.success(user, 'User updated successfully');
  }
}
