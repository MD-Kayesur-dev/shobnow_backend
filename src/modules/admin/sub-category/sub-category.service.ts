import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../prisma/generated/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { StorageService } from '../../../shared/storage/storage.service';
import { ResponseHelper } from '../../../common/helpers/response.helper';
import { ensureUniqueSlug } from '../../../common/helpers/slug.helper';
import { resolveUniqueSortOrder } from '../../../common/helpers/sort-order.helper';
import { getPagination } from '../../../common/dto/pagination-query.dto';
import {
  AlreadyExistsException,
  ConflictException,
  NotFoundException,
} from '../../../common/exceptions/business.exception';
import { CreateSubCategoryDto } from './dto/create-sub-category.dto';
import { UpdateSubCategoryDto } from './dto/update-sub-category.dto';
import { QuerySubCategoryDto } from './dto/query-sub-category.dto';

@Injectable()
export class SubCategoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  private categorySelect = {
    id: true,
    name: true,
    slug: true,
  } as const;

  private buildListWhere(
    query: QuerySubCategoryDto,
  ): Prisma.SubCategoryWhereInput {
    const where: Prisma.SubCategoryWhereInput = {};

    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }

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

  private async resolveUniqueSlug(name: string, excludeId?: string) {
    return ensureUniqueSlug(name, async (slug) => {
      const existing = await this.prisma.subCategory.findFirst({
        where: {
          slug,
          ...(excludeId ? { NOT: { id: excludeId } } : {}),
        },
        select: { id: true },
      });
      return !!existing;
    });
  }

  private async resolveSortOrder(
    categoryId: string,
    provided?: number,
    excludeId?: string,
  ) {
    return resolveUniqueSortOrder({
      provided,
      resourceLabel: 'Sub-category',
      getMax: async () => {
        const result = await this.prisma.subCategory.aggregate({
          where: { categoryId },
          _max: { sortOrder: true },
        });
        return result._max.sortOrder;
      },
      isTaken: async (sortOrder) => {
        const existing = await this.prisma.subCategory.findFirst({
          where: {
            categoryId,
            sortOrder,
            ...(excludeId ? { NOT: { id: excludeId } } : {}),
          },
          select: { id: true },
        });
        return !!existing;
      },
    });
  }

  async create(dto: CreateSubCategoryDto, image?: Express.Multer.File) {
    const parentCategory = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
    });

    if (!parentCategory || parentCategory.isDeleted) {
      throw new NotFoundException('Parent Category');
    }

    const existingName = await this.prisma.subCategory.findUnique({
      where: { name: dto.name },
    });

    if (existingName) {
      throw new AlreadyExistsException(`Sub-category with name '${dto.name}'`);
    }

    const slug = await this.resolveUniqueSlug(dto.name);
    const sortOrder = await this.resolveSortOrder(
      dto.categoryId,
      dto.sortOrder,
    );
    let imagePath: string | undefined;

    try {
      if (image) {
        imagePath = await this.storage.save(image, 'sub-categories');
      }

      const subCategory = await this.prisma.subCategory.create({
        data: {
          name: dto.name,
          slug,
          image: imagePath,
          categoryId: dto.categoryId,
          isActive: dto.isActive ?? true,
          sortOrder,
        },
        include: {
          category: { select: this.categorySelect },
        },
      });

      return ResponseHelper.created(
        subCategory,
        'Sub-category created successfully',
      );
    } catch (error) {
      if (imagePath) {
        await this.storage.delete(imagePath);
      }
      throw error;
    }
  }

  async findAll(query: QuerySubCategoryDto) {
    const { page, limit, skip } = getPagination(query);
    const where = this.buildListWhere(query);

    const [subCategories, total] = await this.prisma.$transaction([
      this.prisma.subCategory.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
        include: {
          category: { select: this.categorySelect },
          _count: {
            select: { products: true },
          },
        },
      }),
      this.prisma.subCategory.count({ where }),
    ]);

    return ResponseHelper.paginated(
      subCategories,
      ResponseHelper.buildPaginationMeta(total, page, limit),
      'Sub-categories retrieved successfully',
    );
  }

  async findOne(id: string) {
    const subCategory = await this.prisma.subCategory.findUnique({
      where: { id },
      include: {
        category: { select: this.categorySelect },
        _count: {
          select: { products: true },
        },
      },
    });

    if (!subCategory) {
      throw new NotFoundException('Sub-category');
    }

    return ResponseHelper.success(
      subCategory,
      'Sub-category retrieved successfully',
    );
  }

  async update(
    id: string,
    dto: UpdateSubCategoryDto,
    image?: Express.Multer.File,
  ) {
    const subCategory = await this.prisma.subCategory.findUnique({
      where: { id },
    });

    if (!subCategory) {
      throw new NotFoundException('Sub-category');
    }

    const targetCategoryId = dto.categoryId || subCategory.categoryId;

    if (dto.categoryId && dto.categoryId !== subCategory.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });

      if (!category || category.isDeleted) {
        throw new NotFoundException('Parent Category');
      }
    }

    if (dto.name && dto.name !== subCategory.name) {
      const existingName = await this.prisma.subCategory.findFirst({
        where: { name: dto.name, NOT: { id } },
      });

      if (existingName) {
        throw new AlreadyExistsException(
          `Sub-category with name '${dto.name}'`,
        );
      }
    }

    let slug: string | undefined;
    if (dto.name && dto.name !== subCategory.name) {
      slug = await this.resolveUniqueSlug(dto.name, id);
    }

    const categoryChanged = targetCategoryId !== subCategory.categoryId;
    const sortOrderChanged =
      dto.sortOrder !== undefined && dto.sortOrder !== subCategory.sortOrder;

    let sortOrder: number | undefined;
    if (categoryChanged || sortOrderChanged) {
      sortOrder = await this.resolveSortOrder(
        targetCategoryId,
        sortOrderChanged ? dto.sortOrder : undefined,
        id,
      );
    }

    let imagePath: string | undefined;

    try {
      if (image) {
        imagePath = await this.storage.save(image, 'sub-categories');
      }

      const updated = await this.prisma.subCategory.update({
        where: { id },
        data: {
          name: dto.name,
          ...(slug ? { slug } : {}),
          categoryId: dto.categoryId,
          isActive: dto.isActive,
          ...(sortOrder !== undefined ? { sortOrder } : {}),
          ...(imagePath ? { image: imagePath } : {}),
        },
        include: {
          category: { select: this.categorySelect },
        },
      });

      if (imagePath && subCategory.image) {
        await this.storage.delete(subCategory.image);
      }

      return ResponseHelper.success(
        updated,
        'Sub-category updated successfully',
      );
    } catch (error) {
      if (imagePath) {
        await this.storage.delete(imagePath);
      }
      throw error;
    }
  }

  async remove(id: string) {
    const subCategory = await this.prisma.subCategory.findUnique({
      where: { id },
    });

    if (!subCategory) {
      throw new NotFoundException('Sub-category');
    }

    const productCount = await this.prisma.product.count({
      where: { subCategoryId: id },
    });
    if (productCount > 0) {
      throw new ConflictException(
        `This sub-category cannot be permanently deleted because it is assigned to ${productCount} product${productCount === 1 ? '' : 's'}. Reassign those products or remove their sub-category association, then try again.`,
      );
    }

    await this.prisma.subCategory.delete({ where: { id } });
    await this.storage.delete(subCategory.image);

    return ResponseHelper.success(null, 'Sub-category deleted successfully');
  }
}
