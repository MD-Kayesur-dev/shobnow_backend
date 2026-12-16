import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SupportRequestStatus } from '../../../prisma/generated/client';
import { ResponseHelper } from '../../common/helpers/response.helper';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminSupportRequestsQueryDto } from './dto/admin-support-requests-query.dto';
import { CreateSupportRequestDto } from './dto/create-support-request.dto';
import { UpdateSupportRequestStatusDto } from './dto/update-support-request-status.dto';

@Injectable()
export class SupportService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateSupportRequestDto) {
    const request = await this.prisma.supportRequest.create({
      data: {
        name: dto.name.trim(),
        email: dto.email.trim().toLowerCase(),
        phone: dto.phone?.trim() || null,
        orderId: dto.orderId?.trim() || null,
        subject: dto.subject.trim(),
        message: dto.message.trim(),
      },
    });
    return ResponseHelper.created(
      { id: request.id, reference: request.id.slice(0, 8).toUpperCase(), status: request.status, createdAt: request.createdAt },
      'Your support request has been received.',
    );
  }

  async list(query: AdminSupportRequestsQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const search = query.search?.trim();
    const where: Prisma.SupportRequestWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(search ? {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search, mode: 'insensitive' } },
          { orderId: { contains: search, mode: 'insensitive' } },
          { subject: { contains: search, mode: 'insensitive' } },
          { message: { contains: search, mode: 'insensitive' } },
        ],
      } : {}),
    };
    const [requests, total, newCount, inProgressCount, resolvedCount] = await Promise.all([
      this.prisma.supportRequest.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.supportRequest.count({ where }),
      this.prisma.supportRequest.count({ where: { status: SupportRequestStatus.NEW } }),
      this.prisma.supportRequest.count({ where: { status: SupportRequestStatus.IN_PROGRESS } }),
      this.prisma.supportRequest.count({ where: { status: SupportRequestStatus.RESOLVED } }),
    ]);
    return {
      ...ResponseHelper.success({ requests, summary: { new: newCount, inProgress: inProgressCount, resolved: resolvedCount } }, 'Support requests retrieved.'),
      meta: ResponseHelper.buildPaginationMeta(total, page, limit),
    };
  }

  async updateStatus(id: string, dto: UpdateSupportRequestStatusDto) {
    const exists = await this.prisma.supportRequest.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Support request not found.');
    const request = await this.prisma.supportRequest.update({
      where: { id },
      data: { status: dto.status, resolvedAt: dto.status === SupportRequestStatus.RESOLVED ? new Date() : null },
    });
    return ResponseHelper.success(request, 'Support request status updated.');
  }
}
