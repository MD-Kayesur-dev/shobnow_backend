import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { JewelryCategory, Prisma, ProductStatus, OrderStatus } from '../../../prisma/generated/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ResponseHelper } from '../../common/helpers/response.helper';
import { CreateProductReviewDto, ProductReviewsQueryDto, StorefrontProductQueryDto } from './storefront-products.dto';

const publishedWhere: Prisma.ProductWhereInput = { status: ProductStatus.ACTIVE, isActive: true, isDeleted: false };

@Injectable()
export class StorefrontProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async filterOptions() {
    const categoryWhere = { isActive: true, isDeleted: false, products: { some: publishedWhere } };
    const subCategoryWhere = { isActive: true, products: { some: publishedWhere } };
    const [categories, brands, prices] = await Promise.all([
      this.prisma.category.findMany({
        where: categoryWhere,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: {
          id: true, name: true, slug: true, image: true,
          _count: { select: { products: { where: publishedWhere } } },
          subCategories: {
            where: subCategoryWhere,
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: { id: true, name: true, slug: true, image: true, _count: { select: { products: { where: publishedWhere } } } },
          },
        },
      }),
      this.prisma.brand.findMany({
        where: { isActive: true, products: { some: publishedWhere } },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, slug: true, logo: true, _count: { select: { products: { where: publishedWhere } } } },
      }),
      this.prisma.product.aggregate({ where: publishedWhere, _min: { price: true }, _max: { price: true } }),
    ]);
    return ResponseHelper.success({ categories, brands, priceRange: { min: Number(prices._min.price ?? 0), max: Number(prices._max.price ?? 0) } }, 'Storefront filters retrieved');
  }

  async list(query: StorefrontProductQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 12;
    const filters: Prisma.ProductWhereInput[] = [];
    if (query.category) filters.push({ category: { is: { OR: [{ slug: query.category }, { name: { equals: query.category, mode: 'insensitive' } }] } } });
    if (query.subcategory) filters.push({ subCategory: { is: { OR: [{ slug: query.subcategory }, { name: { equals: query.subcategory, mode: 'insensitive' } }] } } });
    if (query.brand) filters.push({ brand: { is: { OR: [{ slug: query.brand }, { name: { equals: query.brand, mode: 'insensitive' } }] } } });
    if (query.productCategory) filters.push({ productCategory: query.productCategory });
    if (query.jewelryCategory) filters.push({ jewelryDetails: { is: { category: query.jewelryCategory } } });
    if (query.tryOnEligible) filters.push({
      productCategory: 'JEWELRY',
      jewelryDetails: { is: { category: { in: Object.values(JewelryCategory) } } },
      tryOnAssets: { some: { isActive: true, isApproved: true } },
    });
    if (query.productIds !== undefined) {
      const productIds = query.productIds.split(',').filter((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)).slice(0, 50);
      filters.push({ id: { in: productIds } });
    }
    if (query.minPrice !== undefined || query.maxPrice !== undefined) filters.push({ price: { ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}), ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}) } });
    if (query.inStock) filters.push({ OR: [{ stock: { gt: 0 } }, { variants: { some: { isActive: true, stockQuantity: { gt: 0 } } } }] });
    if (query.onSale) filters.push({ salePrice: { not: null } });
    if (query.search?.trim()) {
      const search = query.search.trim();
      filters.push({ OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { shortDescription: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { brand: { is: { name: { contains: search, mode: 'insensitive' } } } },
      ] });
    }
    const where: Prisma.ProductWhereInput = {
      ...publishedWhere,
      ...(filters.length ? { AND: filters } : {}),
    };
    const orderBy: Prisma.ProductOrderByWithRelationInput[] = query.sort === 'bestselling' || query.sort === 'best-selling' || query.sort === 'popularity'
      ? [{ orderItems: { _count: 'desc' } }, { createdAt: 'desc' }]
      : query.sort === 'price_asc' ? [{ price: 'asc' }, { createdAt: 'desc' }]
      : query.sort === 'price_desc' ? [{ price: 'desc' }, { createdAt: 'desc' }]
      : query.sort === 'newest' || query.sort === 'newness' ? [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }]
      : [{ createdAt: 'desc' }];
    let products: any[];
    let total: number;
    if (query.minRating || query.sort === 'rating') {
      const candidates = await this.prisma.product.findMany({ where, orderBy, select: { id: true, createdAt: true } });
      const aggregates = candidates.length ? await this.prisma.productReview.groupBy({
        by: ['productId'], where: { productId: { in: candidates.map((product) => product.id) } },
        _avg: { rating: true }, _count: { _all: true },
      }) : [];
      const aggregateById = new Map(aggregates.map((row) => [row.productId, row._avg.rating ?? 0]));
      let matchingIds = candidates
        .filter((product) => !query.minRating || (aggregateById.get(product.id) ?? 0) >= query.minRating)
        .map((product) => product.id);
      if (query.sort === 'rating') {
        matchingIds = matchingIds.sort((a, b) => (aggregateById.get(b) ?? 0) - (aggregateById.get(a) ?? 0));
      }
      total = matchingIds.length;
      const ids = matchingIds.slice((page - 1) * limit, page * limit);
      const found = ids.length ? await this.prisma.product.findMany({ where: { id: { in: ids } }, select: {
        id: true, name: true, slug: true, shortDescription: true, description: true,
        productType: true, productCategory: true, condition: true, authenticityType: true,
        authenticityVerified: true, countryOfOrigin: true, manufacturer: true,
        price: true, salePrice: true, stock: true, isFeatured: true, displayType: true, createdAt: true,
        category: { select: { id: true, name: true, slug: true } },
        subCategory: { select: { id: true, name: true, slug: true } },
        brand: { select: { id: true, name: true, slug: true, logo: true } },
        media: { orderBy: { sortOrder: 'asc' }, select: { id: true, imageUrl: true, thumbnailUrl: true, imageRole: true, altText: true, isPrimary: true, sortOrder: true } },
        variants: { where: { isActive: true }, select: { id: true, variantName: true, color: true, size: true, weight: true, volume: true, unit: true, sellingPrice: true, stockQuantity: true, isDefault: true } },
        attributes: { orderBy: { sortOrder: 'asc' } },
        jewelryDetails: { select: { category: true } },
        tryOnAssets: { where: { isActive: true, isApproved: true }, select: { id: true, variantId: true } },
      } }) : [];
      const byId = new Map(found.map((product) => [product.id, product]));
      products = ids.map((id) => byId.get(id)).filter(Boolean);
    } else {
      [products, total] = await Promise.all([
        this.prisma.product.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy, select: {
          id: true, name: true, slug: true, shortDescription: true, description: true,
          productType: true, productCategory: true, condition: true, authenticityType: true,
          authenticityVerified: true, countryOfOrigin: true, manufacturer: true,
          price: true, salePrice: true, stock: true, isFeatured: true, displayType: true, createdAt: true,
          category: { select: { id: true, name: true, slug: true } },
          subCategory: { select: { id: true, name: true, slug: true } },
          brand: { select: { id: true, name: true, slug: true, logo: true } },
          media: { orderBy: { sortOrder: 'asc' }, select: { id: true, imageUrl: true, thumbnailUrl: true, imageRole: true, altText: true, isPrimary: true, sortOrder: true } },
          variants: { where: { isActive: true }, select: { id: true, variantName: true, color: true, size: true, weight: true, volume: true, unit: true, sellingPrice: true, stockQuantity: true, isDefault: true } },
          attributes: { orderBy: { sortOrder: 'asc' } },
          jewelryDetails: { select: { category: true } },
          tryOnAssets: { where: { isActive: true, isApproved: true }, select: { id: true, variantId: true } },
        } }),
        this.prisma.product.count({ where }),
      ]);
    }
    const reviews = products.length ? await this.prisma.productReview.groupBy({
      by: ['productId'], where: { productId: { in: products.map(p => p.id) } }, _avg: { rating: true }, _count: { _all: true },
    }) : [];
    const reviewMap = new Map(reviews.map(row => [row.productId, { averageRating: row._avg.rating ?? 0, reviewCount: row._count._all }]));
    const data = products.map(({ _count, ...product }) => ({ ...product, reviewSummary: reviewMap.get(product.id) ?? { averageRating: 0, reviewCount: 0 } }));
    return ResponseHelper.paginated(data, ResponseHelper.buildPaginationMeta(total, page, limit), 'Published products retrieved');
  }

  async get(idOrSlug: string) {
    const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(idOrSlug);
    const product = await this.prisma.product.findFirst({ where: { ...publishedWhere, ...(uuid ? { OR: [{ id: idOrSlug }, { slug: idOrSlug }] } : { slug: idOrSlug }) }, select: {
      id: true, name: true, slug: true, shortDescription: true, description: true, productType: true, productCategory: true,
      condition: true, authenticityType: true, authenticityVerified: true, countryOfOrigin: true, manufacturer: true,
      price: true, salePrice: true, stock: true, isFeatured: true, displayType: true, createdAt: true,
      faq: true,
      category: { select: { id: true, name: true, slug: true } }, subCategory: { select: { id: true, name: true, slug: true } },
      brand: { select: { id: true, name: true, slug: true, logo: true, country: true, website: true, description: true, verificationStatus: true } },
      metadata: { select: { metaTitle: true, metaDescription: true, metaKeywords: true } },
      media: { orderBy: { sortOrder: 'asc' }, select: { id: true, imageUrl: true, thumbnailUrl: true, imageRole: true, altText: true, isPrimary: true, sortOrder: true } },
      variants: { where: { isActive: true }, orderBy: { isDefault: 'desc' }, select: { id: true, variantName: true, sku: true, color: true, size: true, weight: true, volume: true, unit: true, sellingPrice: true, stockQuantity: true, isDefault: true } },
      attributes: { orderBy: { sortOrder: 'asc' } }, cosmeticDetails: true,
      productIngredients: { orderBy: { sortOrder: 'asc' }, include: { ingredient: { select: { name: true, inciName: true, functions: true, allergen: true } } } },
      skinCompatibility: { include: { skinType: { select: { name: true } } } }, concernCompatibility: { include: { concern: { select: { name: true } } } }, contraindications: true,
      jewelryDetails: true, jewelryMeasurements: true, jewelrySizeOptions: true,
      jewelryMaterials: { include: { material: { select: { name: true, type: true } } } }, gemstones: { include: { gemstone: { select: { name: true } } } },
      // Expose eligibility metadata only. The private reference image itself is never sent to the storefront.
      tryOnAssets: { where: { isActive: true, isApproved: true }, select: { id: true, variantId: true } },
    } });
    if (!product) throw new NotFoundException('Published product');
    const [summary, distribution] = await Promise.all([
      this.prisma.productReview.aggregate({ where: { productId: product.id }, _avg: { rating: true }, _count: { _all: true } }),
      this.prisma.productReview.groupBy({ by: ['rating'], where: { productId: product.id }, _count: { _all: true } }),
    ]);
    return ResponseHelper.success({ ...product, reviewSummary: { averageRating: summary._avg.rating ?? 0, reviewCount: summary._count._all, distribution: Object.fromEntries(distribution.map(row => [row.rating, row._count._all])) } }, 'Published product retrieved');
  }

  async listReviews(productId: string, query: ProductReviewsQueryDto) {
    const page = query.page || 1; const limit = query.limit || 10;
    const product = await this.prisma.product.findFirst({ where: { id: productId, ...publishedWhere }, select: { id: true } });
    if (!product) throw new NotFoundException('Published product');
    const [data, total] = await Promise.all([
      this.prisma.productReview.findMany({ where: { productId }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit, select: { id: true, rating: true, title: true, comment: true, isVerifiedPurchase: true, createdAt: true, user: { select: { name: true } } } }),
      this.prisma.productReview.count({ where: { productId } }),
    ]);
    return ResponseHelper.paginated(data, ResponseHelper.buildPaginationMeta(total, page, limit), 'Product reviews retrieved');
  }

  async listRecentReviews() {
    const reviews = await this.prisma.productReview.findMany({
      where: { product: { is: publishedWhere } },
      orderBy: { createdAt: 'desc' },
      take: 12,
      select: {
        id: true,
        rating: true,
        title: true,
        comment: true,
        isVerifiedPurchase: true,
        createdAt: true,
        user: { select: { name: true, avatar: true } },
        product: { select: { name: true, slug: true } },
      },
    });
    return ResponseHelper.success(reviews, 'Recent product reviews retrieved');
  }

  async addReview(productId: string, userId: string, dto: CreateProductReviewDto) {
    const product = await this.prisma.product.findFirst({ where: { id: productId, ...publishedWhere }, select: { id: true } });
    if (!product) throw new NotFoundException('Published product');
    const purchase = await this.prisma.orderItem.findFirst({ where: { productId, order: { userId, status: OrderStatus.DELIVERY_CONFIRMED } }, select: { id: true } });
    if (!purchase) throw new ForbiddenException('A confirmed purchase is required before reviewing this product.');
    const existing = await this.prisma.productReview.findUnique({ where: { productId_userId: { productId, userId } }, select: { id: true } });
    if (existing) throw new ConflictException('You have already reviewed this product. Update your existing review instead.');
    const review = await this.prisma.productReview.create({ data: { productId, userId, rating: dto.rating, title: dto.title?.trim() || null, comment: dto.comment.trim(), isVerifiedPurchase: true }, select: { id: true, productId: true, rating: true, title: true, comment: true, isVerifiedPurchase: true, createdAt: true } });
    return ResponseHelper.success(review, 'Review submitted successfully');
  }

  async updateReview(reviewId: string, userId: string, dto: CreateProductReviewDto) {
    const existing = await this.prisma.productReview.findUnique({ where: { id: reviewId }, select: { id: true, userId: true } });
    if (!existing) throw new NotFoundException('Product review');
    if (existing.userId !== userId) throw new ForbiddenException('You can only update your own review.');
    const review = await this.prisma.productReview.update({ where: { id: reviewId }, data: { rating: dto.rating, title: dto.title?.trim() || null, comment: dto.comment.trim() }, select: { id: true, productId: true, rating: true, title: true, comment: true, isVerifiedPurchase: true, updatedAt: true } });
    return ResponseHelper.success(review, 'Review updated successfully');
  }
}
