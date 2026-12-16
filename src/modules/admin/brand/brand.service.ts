import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../prisma/generated/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { StorageService } from '../../../shared/storage/storage.service';
import { ResponseHelper } from '../../../common/helpers/response.helper';
import { ensureUniqueSlug } from '../../../common/helpers/slug.helper';
import { getPagination } from '../../../common/dto/pagination-query.dto';
import {
  AlreadyExistsException,
  ConflictException,
  NotFoundException,
} from '../../../common/exceptions/business.exception';
import { CreateBrandDto } from './dto/create-brand.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';
import { QueryBrandDto } from './dto/query-brand.dto';

@Injectable()
export class BrandService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  private buildListWhere(query: QueryBrandDto): Prisma.BrandWhereInput {
    const where: Prisma.BrandWhereInput = {};

    if (query.search?.trim()) {
      where.name = {
        contains: query.search.trim(),
        mode: 'insensitive',
      };
    }

    if (typeof query.isActive === 'boolean') {
      where.isActive = query.isActive;
    }

    if (query.verificationStatus) {
      where.verificationStatus = query.verificationStatus;
    }

    return where;
  }

  private async resolveSlug(name: string, excludeId?: string) {
    return ensureUniqueSlug(name, async (slug) => {
      const existing = await this.prisma.brand.findFirst({
        where: {
          slug,
          ...(excludeId ? { NOT: { id: excludeId } } : {}),
        },
        select: { id: true },
      });
      return !!existing;
    });
  }

  async create(dto: CreateBrandDto, logo?: Express.Multer.File) {
    const existingName = await this.prisma.brand.findUnique({
      where: { name: dto.name },
    });

    if (existingName) {
      throw new AlreadyExistsException(`Brand with name '${dto.name}'`);
    }

    const slug = await this.resolveSlug(dto.name);
    let logoPath: string | undefined;

    try {
      if (logo) {
        logoPath = await this.storage.save(logo, 'brands');
      }

      const brand = await this.prisma.brand.create({
        data: {
          name: dto.name,
          slug,
          logo: logoPath,
          country: dto.country,
          website: dto.website,
          description: dto.description,
          verificationStatus: dto.verificationStatus,
          isActive: dto.isActive ?? true,
        },
      });

      return ResponseHelper.created(brand, 'Brand created successfully');
    } catch (error) {
      if (logoPath) {
        await this.storage.delete(logoPath);
      }
      throw error;
    }
  }

  async findAll(query: QueryBrandDto) {
    const { page, limit, skip } = getPagination(query);
    const where = this.buildListWhere(query);

    const [brands, total] = await this.prisma.$transaction([
      this.prisma.brand.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: { products: true },
          },
        },
      }),
      this.prisma.brand.count({ where }),
    ]);

    return ResponseHelper.paginated(
      brands,
      ResponseHelper.buildPaginationMeta(total, page, limit),
      'Brands retrieved successfully',
    );
  }

  async findOne(id: string) {
    const brand = await this.prisma.brand.findUnique({
      where: { id },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    if (!brand) {
      throw new NotFoundException('Brand');
    }

    return ResponseHelper.success(brand, 'Brand retrieved successfully');
  }

  async update(id: string, dto: UpdateBrandDto, logo?: Express.Multer.File) {
    const brand = await this.prisma.brand.findUnique({ where: { id } });

    if (!brand) {
      throw new NotFoundException('Brand');
    }

    if (dto.name && dto.name !== brand.name) {
      const existingName = await this.prisma.brand.findFirst({
        where: { name: dto.name, NOT: { id } },
      });

      if (existingName) {
        throw new AlreadyExistsException(`Brand with name '${dto.name}'`);
      }
    }

    const slug =
      dto.name && dto.name !== brand.name
        ? await this.resolveSlug(dto.name, id)
        : undefined;

    let logoPath: string | undefined;

    try {
      if (logo) {
        logoPath = await this.storage.save(logo, 'brands');
      }

      const updatedBrand = await this.prisma.brand.update({
        where: { id },
        data: {
          name: dto.name,
          ...(slug ? { slug } : {}),
          country: dto.country,
          website: dto.website,
          description: dto.description,
          verificationStatus: dto.verificationStatus,
          isActive: dto.isActive,
          ...(logoPath ? { logo: logoPath } : {}),
        },
      });

      if (logoPath && brand.logo) {
        await this.storage.delete(brand.logo);
      }

      return ResponseHelper.success(updatedBrand, 'Brand updated successfully');
    } catch (error) {
      if (logoPath) {
        await this.storage.delete(logoPath);
      }
      throw error;
    }
  }

  async remove(id: string) {
    const brand = await this.prisma.brand.findUnique({ where: { id } });

    if (!brand) {
      throw new NotFoundException('Brand');
    }

    const productCount = await this.prisma.product.count({
      where: { brandId: id },
    });
    if (productCount > 0) {
      throw new ConflictException(
        `Cannot delete this brand because it is assigned to ${productCount} product${productCount === 1 ? '' : 's'}. Reassign those products to another brand or remove their brand association, then try again.`,
      );
    }

    await this.prisma.brand.delete({ where: { id } });
    await this.storage.delete(brand.logo);

    return ResponseHelper.success(null, 'Brand deleted successfully');
  }
}
