import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotFoundException } from '../../common/exceptions/business.exception';
import { ResponseHelper } from '../../common/helpers/response.helper';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async findCategories() {
    const categories = await this.prisma.category.findMany({
      where: { isActive: true, isDeleted: false },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        image: true,
        sortOrder: true,
        _count: {
          select: {
            products: {
              where: { status: 'ACTIVE', isActive: true, isDeleted: false },
            },
            subCategories: { where: { isActive: true } },
          },
        },
        subCategories: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          select: {
            id: true,
            name: true,
            slug: true,
            image: true,
            sortOrder: true,
            _count: {
              select: {
                products: {
                  where: { status: 'ACTIVE', isActive: true, isDeleted: false },
                },
              },
            },
          },
        },
      },
    });
    return ResponseHelper.success(categories, 'Categories retrieved successfully');
  }

  async findSubCategories(categoryId: string) {
    const category = await this.prisma.category.findFirst({
      where: { id: categoryId, isActive: true, isDeleted: false },
      select: { id: true },
    });
    if (!category) throw new NotFoundException('Active Category');

    const subCategories = await this.prisma.subCategory.findMany({
      where: {
        categoryId,
        isActive: true,
        category: { is: { isActive: true, isDeleted: false } },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        image: true,
        categoryId: true,
        sortOrder: true,
      },
    });
    return ResponseHelper.success(
      subCategories,
      'Sub-categories retrieved successfully',
    );
  }

  async findBrands() {
    const brands = await this.prisma.brand.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        logo: true,
        country: true,
        website: true,
        description: true,
        verificationStatus: true,
        createdAt: true,
        products: {
          where: {
            status: 'ACTIVE',
            isActive: true,
            isDeleted: false,
          },
          select: {
            category: { select: { id: true, name: true, slug: true } },
          },
        },
        _count: {
          select: {
            products: {
              where: {
                status: 'ACTIVE',
                isActive: true,
                isDeleted: false,
              },
            },
          },
        },
      },
    });
    const brandsWithCategories = brands.map(({ products, ...brand }) => ({
      ...brand,
      categories: Array.from(
        new Map(
          products
            .map((product) => product.category)
            .filter((category): category is NonNullable<typeof category> => Boolean(category))
            .map((category) => [category.id, category]),
        ).values(),
      ),
    }));
    return ResponseHelper.success(brandsWithCategories, 'Storefront brands retrieved successfully');
  }
}
