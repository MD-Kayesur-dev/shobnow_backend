import { ConflictException, ForbiddenException } from '@nestjs/common';
import { OrderStatus, ProductStatus } from '../../../prisma/generated/client';
import { StorefrontProductsService } from './storefront-products.service';

describe('StorefrontProductsService reviews', () => {
  const prisma = {
    product: { findFirst: jest.fn() },
    orderItem: { findFirst: jest.fn() },
    productReview: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
  };
  const service = new StorefrontProductsService(prisma as any);
  const productId = 'product-id';
  const userId = 'user-id';
  const dto = { rating: 5, title: 'Lovely', comment: 'Works well for me.' };

  beforeEach(() => jest.clearAllMocks());

  it('creates a verified review after a delivery-confirmed purchase', async () => {
    prisma.product.findFirst.mockResolvedValue({ id: productId });
    prisma.orderItem.findFirst.mockResolvedValue({ id: 'order-item-id' });
    prisma.productReview.findUnique.mockResolvedValue(null);
    prisma.productReview.create.mockResolvedValue({ id: 'review-id', productId, userId, ...dto, isVerifiedPurchase: true });

    await expect(service.addReview(productId, userId, dto)).resolves.toMatchObject({
      success: true,
      data: { id: 'review-id', isVerifiedPurchase: true },
    });
    expect(prisma.product.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: productId, status: ProductStatus.ACTIVE, isActive: true, isDeleted: false } }));
    expect(prisma.orderItem.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { productId, order: { userId, status: OrderStatus.DELIVERY_CONFIRMED } } }));
    expect(prisma.productReview.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ productId, userId, rating: 5, isVerifiedPurchase: true }) }));
  });

  it('rejects a review without a confirmed purchase', async () => {
    prisma.product.findFirst.mockResolvedValue({ id: productId });
    prisma.orderItem.findFirst.mockResolvedValue(null);

    await expect(service.addReview(productId, userId, dto)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.productReview.create).not.toHaveBeenCalled();
  });

  it('prevents a second review from the same user for the product', async () => {
    prisma.product.findFirst.mockResolvedValue({ id: productId });
    prisma.orderItem.findFirst.mockResolvedValue({ id: 'order-item-id' });
    prisma.productReview.findUnique.mockResolvedValue({ id: 'existing-review' });

    await expect(service.addReview(productId, userId, dto)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.productReview.create).not.toHaveBeenCalled();
  });
});

describe('StorefrontProductsService list sorting', () => {
  it('orders newest products with null publishedAt last and createdAt desc', async () => {
    const prisma = {
      product: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      productReview: { groupBy: jest.fn().mockResolvedValue([]) },
    };
    const service = new StorefrontProductsService(prisma as any);

    await service.list({ page: 1, limit: 15, sort: 'newest' });

    expect(prisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [
          { publishedAt: { sort: 'desc', nulls: 'last' } },
          { createdAt: 'desc' },
        ],
      }),
    );
  });

  it('preserves explicit sort order when minRating filter is active', async () => {
    const prisma = {
      product: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      productReview: { groupBy: jest.fn().mockResolvedValue([]) },
    };
    const service = new StorefrontProductsService(prisma as any);

    await service.list({ page: 1, limit: 15, minRating: 4, sort: 'price_asc' });

    expect(prisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ price: 'asc' }, { createdAt: 'desc' }],
      }),
    );
  });
});
