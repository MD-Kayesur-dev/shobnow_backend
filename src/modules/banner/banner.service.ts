import { BadRequestException, Injectable } from '@nestjs/common';
import {
  BannerStatus,
  BannerType,
  Prisma,
} from '../../../prisma/generated/client';
import {
  ConflictException,
  NotFoundException,
} from '../../common/exceptions/business.exception';
import { ResponseHelper } from '../../common/helpers/response.helper';
import { getPagination } from '../../common/dto/pagination-query.dto';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../shared/storage/storage.service';
import { CreateBannerDto } from './dto/create-banner.dto';
import { QueryBannerDto } from './dto/query-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import { BannerSortDirection } from './dto/banner-sort-direction.enum';
import { PublicBannerQueryDto } from './dto/public-banner-query.dto';

@Injectable()
export class BannerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  private typeRouteSegment(type: BannerType) {
    return type === BannerType.LAST_MIDDLE
      ? 'last-middle'
      : type.toLowerCase();
  }

  private typeLabel(type: BannerType) {
    return type.toLowerCase().replace(/_/g, ' ');
  }

  private validateSchedule(startsAt?: string, endsAt?: string) {
    if (startsAt && endsAt && new Date(startsAt) >= new Date(endsAt)) {
      throw new ConflictException(
        'Banner end time must be later than its start time.',
      );
    }
  }

  private async assertStatusChange(
    tx: Prisma.TransactionClient,
    type: BannerType,
    nextStatus: BannerStatus,
    existing?: { status: BannerStatus },
  ) {
    const activeCount = await tx.banner.count({
      where: { type, status: BannerStatus.ACTIVE },
    });
    const currentWasActive = existing?.status === BannerStatus.ACTIVE;
    const nextIsActive = nextStatus === BannerStatus.ACTIVE;
    const countAfter = activeCount - Number(currentWasActive) + Number(nextIsActive);
    const label = this.typeLabel(type);

    const activeLimit =
      type === BannerType.MIDDLE
        ? 1
        : type === BannerType.FOOTER || type === BannerType.LAST_MIDDLE
          ? 2
          : 4;
    if (countAfter > activeLimit) {
      throw new ConflictException(
        `Only ${activeLimit} ${label} banner${activeLimit === 1 ? '' : 's'} can be active at once. Change another banner to DRAFT before activating this one.`,
      );
    }
    if (
      (type === BannerType.PRIMARY || type === BannerType.SECONDARY) &&
      countAfter < 1
    ) {
      throw new ConflictException(
        `At least 1 ${label} banner must remain ACTIVE. Create or activate an active ${label} banner before saving this one as DRAFT.`,
      );
    }
  }

  private async assertPositionAvailable(
    tx: Prisma.TransactionClient,
    type: BannerType,
    position: number,
    excludeId?: string,
  ) {
    const occupied = await tx.banner.findFirst({
      where: {
        type,
        position,
        status: BannerStatus.ACTIVE,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true, title: true, type: true, position: true, status: true },
    });
    if (occupied) {
      throw new ConflictException(
        `Position ${position} already has an active ${this.typeLabel(type)} banner. Draft the existing banner or choose another position.`,
        {
          conflictingBanner: occupied,
          updateRoute: `/api/v1/admin/banners/${this.typeRouteSegment(type)}/${occupied.id}`,
        },
      );
    }
  }

  private rethrowWriteConflict(error: unknown): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error.code === 'P2034' || error.code === 'P2002')
    ) {
      throw new ConflictException(
        error.code === 'P2002'
          ? 'That banner position is already occupied. Refresh the banner list and choose another position from 1 to 4.'
          : 'Banner status changed at the same time as another request. Refresh the banner list and try again.',
      );
    }
    throw error;
  }

  async create(
    type: BannerType,
    dto: CreateBannerDto,
    image: Express.Multer.File,
  ) {
    if (type !== BannerType.PRIMARY && (dto.startsAt || dto.endsAt)) {
      throw new BadRequestException(
        `${type.toLowerCase()} banners do not support start or end scheduling.`,
      );
    }
    this.validateSchedule(dto.startsAt, dto.endsAt);
    const imagePath = await this.storage.save(image, 'banners');

    try {
      const status = dto.status ?? BannerStatus.ACTIVE;
      const hasNoOrder =
        type === BannerType.MIDDLE ||
        type === BannerType.FOOTER ||
        type === BannerType.LAST_MIDDLE;
      const position = type === BannerType.MIDDLE ? null : (dto.position ?? 1);
      const sortOrder = hasNoOrder ? null : (dto.sortOrder ?? position);
      const banner = await this.prisma.$transaction(
        async (tx) => {
          if (status === BannerStatus.ACTIVE && position !== null) {
            await this.assertPositionAvailable(tx, type, position);
          }
          await this.assertStatusChange(tx, type, status);
          return tx.banner.create({
            data: {
              title: dto.title,
              subtitle: dto.subtitle,
              image: imagePath,
              targetUrl: dto.targetUrl,
              type,
              position,
              sortOrder,
              status,
              startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
              endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return ResponseHelper.success(banner, 'Banner created successfully');
    } catch (error) {
      await this.storage.delete(imagePath);
      this.rethrowWriteConflict(error);
    }
  }

  async findAll(query: QueryBannerDto) {
    const { page, limit, skip } = getPagination(query);
    const where: Prisma.BannerWhereInput = {
      ...(query.type ? { type: query.type } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const sortDirection =
      query.sortDirection === BannerSortDirection.DESC ? 'desc' : 'asc';
    const [banners, total] = await this.prisma.$transaction([
      this.prisma.banner.findMany({
        where,
        skip,
        take: limit,
        orderBy: [
          { type: 'asc' },
          { sortOrder: sortDirection },
          { position: 'asc' },
          { createdAt: 'desc' },
        ],
      }),
      this.prisma.banner.count({ where }),
    ]);
    return ResponseHelper.paginated(
      banners,
      ResponseHelper.buildPaginationMeta(total, page, limit),
      'Banners retrieved successfully',
    );
  }

  async findOne(id: string) {
    const banner = await this.prisma.banner.findUnique({ where: { id } });
    if (!banner) throw new NotFoundException('Banner');
    return ResponseHelper.success(banner, 'Banner retrieved successfully');
  }

  async findHomepageBanners(sortDirection: BannerSortDirection = BannerSortDirection.ASC) {
    const now = new Date();
    const banners = await this.prisma.banner.findMany({
      where: {
        status: BannerStatus.ACTIVE,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
      orderBy: [
        { type: 'asc' },
        { sortOrder: sortDirection === BannerSortDirection.DESC ? 'desc' : 'asc' },
        { position: 'asc' },
      ],
    });
    return ResponseHelper.success(
      banners,
      'Homepage banners retrieved successfully',
    );
  }

  async findActiveMiddleBanner() {
    const banner = await this.prisma.banner.findFirst({
      where: {
        type: BannerType.MIDDLE,
        status: BannerStatus.ACTIVE,
      },
      orderBy: { updatedAt: 'desc' },
    });
    return ResponseHelper.success(
      banner,
      'Active middle banner retrieved successfully',
    );
  }

  async findActiveTwoSlotBanners(
    type: typeof BannerType.FOOTER | typeof BannerType.LAST_MIDDLE,
  ) {
    const banners = await this.prisma.banner.findMany({
      where: { type, status: BannerStatus.ACTIVE },
      orderBy: { position: 'asc' },
    });
    return ResponseHelper.success(
      banners,
      `Active ${this.typeLabel(type)} banners retrieved successfully`,
    );
  }

  async findPublicBanners(query: PublicBannerQueryDto) {
    const now = new Date();
    const where: Prisma.BannerWhereInput = {
      status: BannerStatus.ACTIVE,
      ...(query.type ? { type: query.type } : {}),
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      ],
    };
    const direction = query.sortDirection === BannerSortDirection.DESC ? 'desc' : 'asc';
    const orderBy: Prisma.BannerOrderByWithRelationInput[] = [
      { type: 'asc' },
      { sortOrder: direction },
      { position: 'asc' },
    ];
    const paginationRequested = query.page !== undefined || query.limit !== undefined;

    if (!paginationRequested) {
      const banners = await this.prisma.banner.findMany({ where, orderBy });
      return ResponseHelper.success(banners, 'Banners retrieved successfully');
    }

    const { page, limit, skip } = getPagination(query);
    const [banners, total] = await this.prisma.$transaction([
      this.prisma.banner.findMany({ where, orderBy, skip, take: limit }),
      this.prisma.banner.count({ where }),
    ]);
    return ResponseHelper.paginated(
      banners,
      ResponseHelper.buildPaginationMeta(total, page, limit),
      'Banners retrieved successfully',
    );
  }

  async update(
    id: string,
    dto: UpdateBannerDto,
    image?: Express.Multer.File,
    expectedType?: BannerType,
  ) {
    const imagePath = image ? await this.storage.save(image, 'banners') : undefined;
    let oldImage: string | null = null;
    try {
      const banner = await this.prisma.$transaction(
        async (tx) => {
          const existing = await tx.banner.findUnique({ where: { id } });
          if (!existing) throw new NotFoundException('Banner');
          if (expectedType && existing.type !== expectedType) {
            throw new BadRequestException(
              `This banner is ${existing.type.toLowerCase()}; use the matching ${existing.type.toLowerCase()} banner update route.`,
            );
          }

          const status = dto.status ?? existing.status;
          const hasNoOrder =
            existing.type === BannerType.MIDDLE ||
            existing.type === BannerType.FOOTER ||
            existing.type === BannerType.LAST_MIDDLE;
          const position =
            existing.type === BannerType.MIDDLE
              ? null
              : (dto.position ?? existing.position);
          const sortOrder = hasNoOrder
            ? null
            : (dto.sortOrder ?? existing.sortOrder);
          if (
            existing.type !== BannerType.PRIMARY &&
            (dto.startsAt !== undefined || dto.endsAt !== undefined)
          ) {
            throw new BadRequestException(
              `${existing.type.toLowerCase()} banners do not support start or end scheduling.`,
            );
          }
          if (status === BannerStatus.ACTIVE && position !== null) {
            await this.assertPositionAvailable(
              tx,
              existing.type,
              position,
              existing.id,
            );
          }
          this.validateSchedule(
            dto.startsAt === undefined
              ? existing.startsAt?.toISOString()
              : dto.startsAt,
            dto.endsAt === undefined
              ? existing.endsAt?.toISOString()
              : dto.endsAt,
          );
          await this.assertStatusChange(tx, existing.type, status, existing);
          oldImage = existing.image;

          return tx.banner.update({
            where: { id },
            data: {
              title: dto.title,
              subtitle: dto.subtitle,
              ...(imagePath ? { image: imagePath } : {}),
              targetUrl: dto.targetUrl,
              type: existing.type,
              position,
              sortOrder,
              status,
              ...(dto.startsAt !== undefined
                ? { startsAt: new Date(dto.startsAt) }
                : {}),
              ...(dto.endsAt !== undefined
                ? { endsAt: new Date(dto.endsAt) }
                : {}),
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      if (imagePath && oldImage) await this.storage.delete(oldImage);
      return ResponseHelper.success(banner, 'Banner updated successfully');
    } catch (error) {
      if (imagePath) await this.storage.delete(imagePath);
      this.rethrowWriteConflict(error);
    }
  }

  async remove(id: string) {
    let image: string | null = null;
    try {
      await this.prisma.$transaction(
        async (tx) => {
          const banner = await tx.banner.findUnique({ where: { id } });
          if (!banner) throw new NotFoundException('Banner');
          if (
            banner.status === BannerStatus.ACTIVE &&
            (banner.type === BannerType.PRIMARY ||
              banner.type === BannerType.SECONDARY)
          ) {
            const count = await tx.banner.count({
              where: { type: banner.type, status: BannerStatus.ACTIVE },
            });
            if (count <= 1) {
              const label = this.typeLabel(banner.type);
              throw new ConflictException(
                `This is the last active ${label} banner. Activate another ${label} banner before deleting it.`,
              );
            }
          }
          image = banner.image;
          await tx.banner.delete({ where: { id } });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      this.rethrowWriteConflict(error);
    }
    if (image) await this.storage.delete(image);
    return ResponseHelper.success(null, 'Banner deleted successfully');
  }
}
