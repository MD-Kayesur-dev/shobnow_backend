import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../prisma/generated/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { StorageService } from '../../../shared/storage/storage.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { QueryCategoryDto } from './dto/query-category.dto';
import { ResponseHelper } from '../../../common/helpers/response.helper';
import { ensureUniqueSlug } from '../../../common/helpers/slug.helper';
import { resolveUniqueSortOrder } from '../../../common/helpers/sort-order.helper';
import { getPagination } from '../../../common/dto/pagination-query.dto';
import {
  AlreadyExistsException,
  ConflictException,
  NotFoundException,
} from '../../../common/exceptions/business.exception';

@Injectable()
export class CategoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  private async resolveSlug(name: string, excludeId?: string) {
    return ensureUniqueSlug(name, async (slug) => {
      const existing = await this.prisma.category.findFirst({
        where: {
          slug,
          ...(excludeId ? { NOT: { id: excludeId } } : {}),
        },
        select: { id: true },
      });
      return !!existing;
    });
  }

  private async resolveSortOrder(provided?: number, excludeId?: string) {
    return resolveUniqueSortOrder({
      provided,
      resourceLabel: 'Category',
      getMax: async () => {
        const result = await this.prisma.category.aggregate({
          _max: { sortOrder: true },
        });
        return result._max.sortOrder;
      },
      isTaken: async (sortOrder) => {
        const existing = await this.prisma.category.findFirst({
          where: {
            sortOrder,
            ...(excludeId ? { NOT: { id: excludeId } } : {}),
          },
          select: { id: true },
        });
        return !!existing;
      },
    });
  }

  async create(dto: CreateCategoryDto, image?: Express.Multer.File) {
    const existingName = await this.prisma.category.findUnique({
      where: { name: dto.name },
    });

    if (existingName) {
      throw new AlreadyExistsException(`Category with name '${dto.name}'`);
    }

    const slug = await this.resolveSlug(dto.name);
    const sortOrder = await this.resolveSortOrder(dto.sortOrder);

    let imagePath: string | undefined;
    try {
      if (image) imagePath = await this.storage.save(image, 'categories');
      const category = await this.prisma.category.create({
        data: {
          name: dto.name,
          slug,
          image: imagePath,
          isActive: dto.isActive ?? true,
          sortOrder,
        },
        include: { subCategories: true },
      });

      return ResponseHelper.created(category, 'Category created successfully');
    } catch (error) {
      if (imagePath) await this.storage.delete(imagePath);
      throw error;
    }
  }

  private buildListWhere(query: QueryCategoryDto): Prisma.CategoryWhereInput {
    const where: Prisma.CategoryWhereInput = {
      isDeleted: false,
    };

    if (query.search?.trim()) {
      where.name = {
        contains: query.search.trim(),
        mode: 'insensitive',
      };
    }

    if (typeof query.isActive === 'boolean') {
      where.isActive = query.isActive;
    }

    return where;
  }

  async findAll(query: QueryCategoryDto) {
    const { page, limit, skip } = getPagination(query);
    const where = this.buildListWhere(query);
    const subCategoryWhere =
      typeof query.isActive === 'boolean'
        ? { isActive: query.isActive }
        : undefined;

    const [categories, total] = await this.prisma.$transaction([
      this.prisma.category.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
        include: {
          subCategories: {
            where: subCategoryWhere,
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
          },
          _count: {
            select: {
              subCategories: true,
              products: { where: { isDeleted: false } },
            },
          },
        },
      }),
      this.prisma.category.count({ where }),
    ]);

    return ResponseHelper.paginated(
      categories,
      ResponseHelper.buildPaginationMeta(total, page, limit),
      'Categories retrieved successfully',
    );
  }

  async findOne(id: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: {
        subCategories: {
          orderBy: { sortOrder: 'asc' },
        },
        _count: {
          select: {
            subCategories: true,
            products: { where: { isDeleted: false } },
          },
        },
      },
    });

    if (!category || category.isDeleted) {
      throw new NotFoundException('Category');
    }

    return ResponseHelper.success(category, 'Category retrieved successfully');
  }

  async update(id: string, dto: UpdateCategoryDto, image?: Express.Multer.File) {
    const category = await this.prisma.category.findUnique({
      where: { id },
    });

    if (!category || category.isDeleted) {
      throw new NotFoundException('Category');
    }

    let slug: string | undefined;
    if (dto.name && dto.name !== category.name) {
      const existingName = await this.prisma.category.findFirst({
        where: {
          name: dto.name,
          NOT: { id },
        },
      });

      if (existingName) {
        throw new AlreadyExistsException(`Category with name '${dto.name}'`);
      }

      slug = await this.resolveSlug(dto.name, id);
    }

    let sortOrder: number | undefined;
    if (dto.sortOrder !== undefined && dto.sortOrder !== category.sortOrder) {
      sortOrder = await this.resolveSortOrder(dto.sortOrder, id);
    }

    let imagePath: string | undefined;
    try {
      if (image) imagePath = await this.storage.save(image, 'categories');
      const updatedCategory = await this.prisma.category.update({
        where: { id },
        data: {
          name: dto.name,
          ...(slug ? { slug } : {}),
          isActive: dto.isActive,
          ...(sortOrder !== undefined ? { sortOrder } : {}),
          ...(imagePath ? { image: imagePath } : {}),
        },
        include: { subCategories: true },
      });

      if (imagePath && category.image) await this.storage.delete(category.image);

      return ResponseHelper.success(updatedCategory, 'Category updated successfully');
    } catch (error) {
      if (imagePath) await this.storage.delete(imagePath);
      throw error;
    }
  }

  async softDelete(id: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
    });

    if (!category || category.isDeleted) {
      throw new NotFoundException('Category');
    }

    await this.prisma.$transaction([
      this.prisma.category.update({
        where: { id },
        data: {
          isDeleted: true,
          deletedAt: new Date(),
          isActive: false,
        },
      }),
      this.prisma.subCategory.updateMany({
        where: { categoryId: id },
        data: { isActive: false },
      }),
    ]);

    return ResponseHelper.success(null, 'Category soft-deleted successfully');
  }

  async permanentDelete(id: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: {
        subCategories: {
          select: { id: true },
        },
      },
    });

    if (!category) {
      throw new NotFoundException('Category');
    }

    const relatedProductCount = await this.prisma.product.count({
      where: {
        OR: [
          { categoryId: id },
          {
            subCategoryId: {
              in: category.subCategories.map((subCategory) => subCategory.id),
            },
          },
        ],
      },
    });

    if (category.subCategories.length > 0 || relatedProductCount > 0) {
      const relations = [
        category.subCategories.length > 0
          ? `${category.subCategories.length} sub-categor${category.subCategories.length === 1 ? 'y' : 'ies'}`
          : null,
        relatedProductCount > 0
          ? `${relatedProductCount} product${relatedProductCount === 1 ? '' : 's'}`
          : null,
      ].filter(Boolean);

      throw new ConflictException(
        `This category cannot be permanently deleted because it is still linked to ${relations.join(' and ')}. Reassign or remove those links first, then try again.`,
      );
    }

    await this.prisma.category.delete({ where: { id } });
    await this.storage.delete(category.image);

    return ResponseHelper.success(
      null,
      'Category permanently deleted successfully',
    );
  }
}
