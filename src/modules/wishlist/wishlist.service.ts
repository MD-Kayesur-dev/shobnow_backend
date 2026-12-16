import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProductStatus } from '../../../prisma/generated/client';
import { ResponseHelper } from '../../common/helpers/response.helper';
import { PrismaService } from '../../prisma/prisma.service';
import { WishlistQueryDto } from './wishlist.dto';

@Injectable()
export class WishlistService {
  constructor(private readonly prisma: PrismaService) {}

  async add(userId: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        status: ProductStatus.ACTIVE,
        isActive: true,
        isDeleted: false,
      },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Active storefront product');

    try {
      const item = await this.prisma.wishlistItem.create({
        data: { userId, productId },
        select: { id: true, productId: true, createdAt: true },
      });
      return ResponseHelper.created(item, 'Product added to your wishlist');
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.wishlistItem.findUnique({
          where: { userId_productId: { userId, productId } },
          select: { id: true, productId: true, createdAt: true },
        });
        if (existing)
          return ResponseHelper.success(
            existing,
            'Product is already in your wishlist',
          );
      }
      throw error;
    }
  }

  async list(userId: string, query: WishlistQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.WishlistItemWhereInput = { userId };
    const [items, total] = await Promise.all([
      this.prisma.wishlistItem.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          createdAt: true,
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
              shortDescription: true,
              price: true,
              salePrice: true,
              stock: true,
              status: true,
              isActive: true,
              isDeleted: true,
              productCategory: true,
              brand: { select: { id: true, name: true, slug: true } },
              media: {
                where: { mediaType: 'IMAGE' },
                orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
                take: 1,
                select: {
                  imageUrl: true,
                  thumbnailUrl: true,
                  altText: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.wishlistItem.count({ where }),
    ]);
    return ResponseHelper.paginated(
      items,
      ResponseHelper.buildPaginationMeta(total, page, limit),
      'Wishlist retrieved successfully',
    );
  }

  async remove(userId: string, productId: string) {
    const result = await this.prisma.wishlistItem.deleteMany({
      where: { userId, productId },
    });
    if (!result.count) throw new NotFoundException('Wishlist item');
    return ResponseHelper.success(null, 'Product removed from your wishlist');
  }
}
