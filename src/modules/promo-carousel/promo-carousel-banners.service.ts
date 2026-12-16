import { BadRequestException, Injectable } from '@nestjs/common';
import { ConflictException, NotFoundException } from '../../common/exceptions/business.exception';
import { getPagination, PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { ResponseHelper } from '../../common/helpers/response.helper';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../shared/storage/storage.service';
import { PromoCarouselBannerStatus, Prisma } from '../../../prisma/generated/client';
import { CreatePromoCarouselBannerDto } from './dto/create-promo-carousel-banner.dto';
import { QueryPromoCarouselBannerDto } from './dto/query-promo-carousel-banner.dto';
import { UpdatePromoCarouselBannerDto } from './dto/update-promo-carousel-banner.dto';

const MAX_ACTIVE_BANNERS = 4;

@Injectable()
export class PromoCarouselBannersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  private validateSchedule(startsAt?: string | Date | null, endsAt?: string | Date | null) {
    if (startsAt && endsAt && new Date(startsAt) >= new Date(endsAt)) {
      throw new BadRequestException('The banner end time must be later than its start time.');
    }
  }

  private async assertActiveSlot(
    tx: Prisma.TransactionClient,
    status: PromoCarouselBannerStatus,
    position: number,
    excludeId?: string,
  ) {
    if (status !== PromoCarouselBannerStatus.ACTIVE) return;

    const [activeCount, occupied] = await Promise.all([
      tx.promoCarouselBanner.count({
        where: {
          status: PromoCarouselBannerStatus.ACTIVE,
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
      }),
      tx.promoCarouselBanner.findFirst({
        where: {
          status: PromoCarouselBannerStatus.ACTIVE,
          position,
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
        select: { id: true },
      }),
    ]);

    if (activeCount >= MAX_ACTIVE_BANNERS) {
      throw new ConflictException('All four promo carousel positions are active. Draft or remove a banner first.');
    }
    if (occupied) {
      throw new ConflictException(`Promo carousel position ${position} already has an active banner.`);
    }
  }

  private rethrowWriteConflict(error: unknown): never {
    if (typeof error === 'object' && error !== null && 'code' in error) {
      if (error.code === 'P2002') {
        throw new ConflictException('That promo carousel position is already occupied. Refresh and choose another position.');
      }
      if (error.code === 'P2034') {
        throw new ConflictException('Promo carousel banners changed at the same time. Refresh and try again.');
      }
    }
    throw error;
  }

  async findPublic() {
    const now = new Date();
    const banners = await this.prisma.promoCarouselBanner.findMany({
      where: {
        status: PromoCarouselBannerStatus.ACTIVE,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
      orderBy: [{ sortOrder: 'asc' }, { position: 'asc' }, { createdAt: 'desc' }],
    });
    return ResponseHelper.success(banners, 'Promotional carousel banners retrieved');
  }

  async findAll(query: QueryPromoCarouselBannerDto) {
    const { page, limit, skip } = getPagination(query as PaginationQueryDto);
    const where = query.status ? { status: query.status } : {};
    const [banners, total] = await this.prisma.$transaction([
      this.prisma.promoCarouselBanner.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ sortOrder: 'asc' }, { position: 'asc' }, { updatedAt: 'desc' }],
      }),
      this.prisma.promoCarouselBanner.count({ where }),
    ]);
    return ResponseHelper.paginated(
      banners,
      ResponseHelper.buildPaginationMeta(total, page, limit),
      'Promotional carousel banners retrieved',
    );
  }

  async findOne(id: string) {
    const banner = await this.prisma.promoCarouselBanner.findUnique({ where: { id } });
    if (!banner) throw new NotFoundException('Promotional carousel banner');
    return ResponseHelper.success(banner, 'Promotional carousel banner retrieved');
  }

  async create(dto: CreatePromoCarouselBannerDto, image: Express.Multer.File) {
    this.validateSchedule(dto.startsAt, dto.endsAt);
    const imagePath = await this.storage.save(image, 'promo-carousel');
    try {
      const banner = await this.prisma.$transaction(
        async (tx) => {
          await this.assertActiveSlot(tx, dto.status ?? PromoCarouselBannerStatus.ACTIVE, dto.position);
          return tx.promoCarouselBanner.create({
            data: {
              title: dto.title,
              subtitle: dto.subtitle,
              image: imagePath,
              targetUrl: dto.targetUrl,
              position: dto.position,
              sortOrder: dto.sortOrder ?? dto.position,
              status: dto.status ?? PromoCarouselBannerStatus.ACTIVE,
              startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
              endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return ResponseHelper.success(banner, 'Promotional carousel banner created');
    } catch (error) {
      await this.storage.delete(imagePath);
      this.rethrowWriteConflict(error);
    }
  }

  async update(id: string, dto: UpdatePromoCarouselBannerDto, image?: Express.Multer.File) {
    const imagePath = image ? await this.storage.save(image, 'promo-carousel') : undefined;
    let oldImage: string | null = null;
    try {
      const banner = await this.prisma.$transaction(
        async (tx) => {
          const existing = await tx.promoCarouselBanner.findUnique({ where: { id } });
          if (!existing) throw new NotFoundException('Promotional carousel banner');

          const startsAt = dto.startsAt !== undefined ? (dto.startsAt ? new Date(dto.startsAt) : null) : existing.startsAt;
          const endsAt = dto.endsAt !== undefined ? (dto.endsAt ? new Date(dto.endsAt) : null) : existing.endsAt;
          this.validateSchedule(startsAt, endsAt);
          const status = dto.status ?? existing.status;
          const position = dto.position ?? existing.position;
          await this.assertActiveSlot(tx, status, position, id);
          if (imagePath) oldImage = existing.image;

          return tx.promoCarouselBanner.update({
            where: { id },
            data: {
              ...(dto.title !== undefined ? { title: dto.title } : {}),
              ...(dto.subtitle !== undefined ? { subtitle: dto.subtitle } : {}),
              ...(dto.targetUrl !== undefined ? { targetUrl: dto.targetUrl } : {}),
              ...(dto.position !== undefined ? { position: dto.position } : {}),
              ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
              ...(dto.status !== undefined ? { status: dto.status } : {}),
              ...(dto.startsAt !== undefined ? { startsAt: dto.startsAt ? new Date(dto.startsAt) : null } : {}),
              ...(dto.endsAt !== undefined ? { endsAt: dto.endsAt ? new Date(dto.endsAt) : null } : {}),
              ...(imagePath ? { image: imagePath } : {}),
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      if (imagePath && oldImage) await this.storage.delete(oldImage);
      return ResponseHelper.success(banner, 'Promotional carousel banner updated');
    } catch (error) {
      if (imagePath) await this.storage.delete(imagePath);
      this.rethrowWriteConflict(error);
    }
  }

  async remove(id: string) {
    const banner = await this.prisma.promoCarouselBanner.findUnique({ where: { id } });
    if (!banner) throw new NotFoundException('Promotional carousel banner');
    await this.prisma.promoCarouselBanner.delete({ where: { id } });
    await this.storage.delete(banner.image);
    return ResponseHelper.success(null, 'Promotional carousel banner deleted');
  }
}
