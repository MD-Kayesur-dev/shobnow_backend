import { Injectable } from '@nestjs/common';
import { NewsletterStatus, Prisma } from '../../../prisma/generated/client';
import { isUUID } from 'class-validator';
import { getPagination } from '../../common/dto/pagination-query.dto';
import { ResponseHelper } from '../../common/helpers/response.helper';
import { PrismaService } from '../../prisma/prisma.service';
import { NewsletterQueryDto } from './dto/newsletter-query.dto';
import { SubscribeNewsletterDto } from './dto/subscribe-newsletter.dto';

@Injectable()
export class NewsletterService {
  constructor(private readonly prisma: PrismaService) {}

  async subscribe(dto: SubscribeNewsletterDto, visitorIdHeader?: string) {
    const email = dto.email.trim().toLowerCase();
    const visitorId = visitorIdHeader && isUUID(visitorIdHeader) ? visitorIdHeader : null;
    await this.prisma.newsletterSubscriber.upsert({
      where: { email },
      create: { email, source: dto.source?.trim() || null, visitorId },
      update: {
        status: NewsletterStatus.SUBSCRIBED,
        source: dto.source?.trim() || undefined,
        visitorId: visitorId ?? undefined,
        subscribedAt: new Date(),
        unsubscribedAt: null,
      },
    });

    // Keep the response identical for new signups and existing addresses.
    return ResponseHelper.success(
      null,
      'Thanks for subscribing. You are on the Shop Now updates list.',
    );
  }

  async list(query: NewsletterQueryDto) {
    const { page, limit, skip } = getPagination(query);
    const where: Prisma.NewsletterSubscriberWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search?.trim()
        ? { email: { contains: query.search.trim(), mode: 'insensitive' } }
        : {}),
    };

    const [rows, total, subscribed, unsubscribed] = await Promise.all([
      this.prisma.newsletterSubscriber.findMany({
        where,
        orderBy: { subscribedAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          email: true,
          status: true,
          source: true,
          visitorId: true,
          subscribedAt: true,
          unsubscribedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.newsletterSubscriber.count({ where }),
      this.prisma.newsletterSubscriber.count({
        where: { status: NewsletterStatus.SUBSCRIBED },
      }),
      this.prisma.newsletterSubscriber.count({
        where: { status: NewsletterStatus.UNSUBSCRIBED },
      }),
    ]);

    return {
      ...ResponseHelper.success(
        {
          subscribers: rows,
          summary: { total: subscribed + unsubscribed, subscribed, unsubscribed },
        },
        'Newsletter subscribers retrieved successfully',
      ),
      meta: ResponseHelper.buildPaginationMeta(total, page, limit),
    };
  }
}
