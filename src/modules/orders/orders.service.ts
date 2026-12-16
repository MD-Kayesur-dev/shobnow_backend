import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import {
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrderStatus,
  Prisma,
  ProductStatus,
} from '../../../prisma/generated/client';
import { ResponseHelper } from '../../common/helpers/response.helper';
import { PrismaService } from '../../prisma/prisma.service';
import { calculateCouponDiscount } from '../coupons/coupon.util';
import { DELIVERY_FEES, FREE_DELIVERY_THRESHOLD } from './delivery.constants';
import {
  AdminOrdersQueryDto,
  CreateOrderDto,
  OrderListQueryDto,
  ReviewPaymentDto,
  SubmitPaymentDto,
} from './orders.dto';

const paymentMethodNames: Record<OrderPaymentMethod, string> = {
  CALL_CONFIRMATION: 'Phone confirmation',
  BKASH: 'bKash',
  NAGAD: 'Nagad',
  ROCKET: 'Rocket',
  BANK_TRANSFER: 'Bank transfer',
};

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  getDeliveryConfig() {
    return ResponseHelper.success({
      freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD,
      deliveryFees: DELIVERY_FEES,
    }, 'Delivery configuration retrieved');
  }

  private getPaymentDestination(method: OrderPaymentMethod) {
    if (method === OrderPaymentMethod.CALL_CONFIRMATION) return null;
    const keyByMethod: Record<OrderPaymentMethod, string> = {
      CALL_CONFIRMATION: '',
      BKASH: 'PAYMENT_BKASH_NUMBER',
      NAGAD: 'PAYMENT_NAGAD_NUMBER',
      ROCKET: 'PAYMENT_ROCKET_NUMBER',
      BANK_TRANSFER: 'PAYMENT_BANK_DETAILS',
    };
    const destination = this.config.get<string>(keyByMethod[method])?.trim();
    if (!destination) {
      throw new ServiceUnavailableException(
        `${paymentMethodNames[method]} payment is not configured. Set ${keyByMethod[method]} in the backend .env file.`,
      );
    }
    return { method, methodName: paymentMethodNames[method], destination };
  }

  listPaymentMethods() {
    const keys: Record<OrderPaymentMethod, string> = {
      CALL_CONFIRMATION: '',
      BKASH: 'PAYMENT_BKASH_NUMBER',
      NAGAD: 'PAYMENT_NAGAD_NUMBER',
      ROCKET: 'PAYMENT_ROCKET_NUMBER',
      BANK_TRANSFER: 'PAYMENT_BANK_DETAILS',
    };
    const methods = Object.values(OrderPaymentMethod)
      .map((method) => {
        if (method === OrderPaymentMethod.CALL_CONFIRMATION) {
          return { method, methodName: paymentMethodNames[method], destination: null, available: true };
        }
        const destination = this.config.get<string>(keys[method])?.trim();
        return {
          method,
          methodName: paymentMethodNames[method],
          destination: destination || null,
          available: Boolean(destination),
        };
      })
      .filter((method) => method.available);
    return ResponseHelper.success(
      methods,
      'Configured payment methods retrieved successfully',
    );
  }

  async create(userId: string | null, dto: CreateOrderDto) {
    if (dto.couponCode && !userId) {
      throw new UnauthorizedException('Sign in to apply a coupon to your order.');
    }
    const destination = this.getPaymentDestination(dto.paymentMethod);
    const duplicateKeys = dto.items.map(
      (item) => `${item.productId}:${item.variantId ?? ''}`,
    );
    if (new Set(duplicateKeys).size !== duplicateKeys.length) {
      throw new BadRequestException(
        'Each product/variant must appear only once in an order.',
      );
    }

    const productIds = [...new Set(dto.items.map((item) => item.productId))];
    const orderNumber = this.createOrderNumber();

    const order = await this.prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: {
          id: { in: productIds },
          status: ProductStatus.ACTIVE,
          isActive: true,
          isDeleted: false,
        },
        include: {
          variants: { where: { isActive: true } },
          media: {
            where: { mediaType: 'IMAGE' },
            orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
            take: 1,
            select: { imageUrl: true },
          },
        },
      });
      const productById = new Map(products.map((product) => [product.id, product]));
      if (products.length !== productIds.length) {
        throw new NotFoundException(
          'One or more products are unavailable for purchase.',
        );
      }

      let subtotal = new Prisma.Decimal(0);
      const snapshots: Prisma.OrderItemCreateWithoutOrderInput[] = [];

      for (const requested of dto.items) {
        const product = productById.get(requested.productId)!;
        let variant = requested.variantId
          ? product.variants.find((item) => item.id === requested.variantId)
          : undefined;

        if (requested.variantId && !variant) {
          throw new NotFoundException(
            `The selected variant is not active for ${product.name}.`,
          );
        }
        if (product.productType === 'VARIABLE' && !variant) {
          throw new BadRequestException(
            `Choose a variant for ${product.name} before ordering.`,
          );
        }
        if (!variant && product.variants.length > 0) {
          throw new BadRequestException(
            `Choose a variant for ${product.name} before ordering.`,
          );
        }

        const unitPrice = variant
          ? variant.sellingPrice
          : product.salePrice && product.salePrice.lessThan(product.price)
            ? product.salePrice
            : product.price;

        const stockUpdate = variant
          ? await tx.productVariant.updateMany({
              where: {
                id: variant.id,
                productId: product.id,
                isActive: true,
                stockQuantity: { gte: requested.quantity },
              },
              data: { stockQuantity: { decrement: requested.quantity } },
            })
          : await tx.product.updateMany({
              where: {
                id: product.id,
                status: ProductStatus.ACTIVE,
                isActive: true,
                isDeleted: false,
                stock: { gte: requested.quantity },
              },
              data: { stock: { decrement: requested.quantity } },
            });
        if (!stockUpdate.count) {
          throw new ConflictException(
            `Not enough stock for ${product.name}. Please refresh the product and try again.`,
          );
        }

        const lineTotal = unitPrice.mul(requested.quantity);
        subtotal = subtotal.add(lineTotal);
        snapshots.push({
          product: { connect: { id: product.id } },
          ...(variant ? { variant: { connect: { id: variant.id } } } : {}),
          productName: product.name,
          productSlug: product.slug,
          sku: variant?.sku ?? product.sku,
          variantName: variant?.variantName,
          imageUrl: product.media[0]?.imageUrl,
          unitPrice,
          quantity: requested.quantity,
          lineTotal,
        });
      }

      const deliveryFee = new Prisma.Decimal(
        subtotal.greaterThanOrEqualTo(FREE_DELIVERY_THRESHOLD) ? 0 : dto.area === 'outside' ? DELIVERY_FEES.outside : DELIVERY_FEES.inside,
      );
      const couponCode = dto.couponCode?.trim().toUpperCase() || null;
      let discountAmount = new Prisma.Decimal(0);
      if (couponCode) {
        const coupon = await tx.coupon.findUnique({ where: { code: couponCode } });
        if (!coupon) throw new BadRequestException('Coupon code was not found.');
        discountAmount = calculateCouponDiscount(coupon, subtotal);
        if (userId && coupon.perUserLimit !== null) {
          const priorUses = await tx.order.count({ where: { userId, couponCode, status: { not: OrderStatus.CANCELLED } } });
          if (priorUses >= coupon.perUserLimit) throw new BadRequestException('You have already used this coupon the maximum number of times.');
        }
        const updatedCoupon = await tx.coupon.updateMany({
          where: {
            id: coupon.id,
            isActive: true,
            ...(coupon.usageLimit !== null ? { usageCount: { lt: coupon.usageLimit } } : {}),
          },
          data: { usageCount: { increment: 1 } },
        });
        if (!updatedCoupon.count) throw new ConflictException('This coupon has just reached its usage limit. Please try another code.');
      }
      const total = subtotal.add(deliveryFee).sub(discountAmount);
      return tx.order.create({
        data: {
          orderNumber,
          userId,
          paymentMethod: dto.paymentMethod,
          subtotal,
          discountAmount,
          couponCode,
          deliveryFee,
          total,
          recipientName: dto.recipientName,
          recipientPhone: dto.recipientPhone,
          recipientEmail: dto.recipientEmail,
          addressLine: dto.addressLine,
          city: dto.city,
          area: dto.area,
          postalCode: dto.postalCode,
          customerNote: dto.customerNote,
          items: { create: snapshots },
          events: {
            create: {
              status: OrderStatus.PENDING_PAYMENT,
              message: dto.paymentMethod === OrderPaymentMethod.CALL_CONFIRMATION
                ? 'Order placed. Awaiting phone confirmation by the Shop Now team.'
                : 'Order placed. Complete payment using the order number as reference.',
              createdById: userId,
            },
          },
        },
        include: { items: true, events: { orderBy: { createdAt: 'asc' } } },
      });
    });

    return ResponseHelper.created(
      {
        ...order,
        ...(destination ? { paymentInstructions: {
          ...destination,
          amount: order.total,
          reference: order.orderNumber,
          instructions:
            'Transfer the exact total to this merchant account and use the order number as the payment reference. Then submit your transaction ID for review.',
        } } : { paymentInstructions: { method: dto.paymentMethod, methodName: paymentMethodNames[dto.paymentMethod], amount: order.total, reference: order.orderNumber, instructions: 'Our team will call the phone number provided to confirm your order.' } }),
      },
      destination ? 'Order placed. Complete payment and submit the transaction ID for confirmation.' : 'Order placed. Our team will call you to confirm delivery.',
    );
  }

  async submitPayment(userId: string, orderId: string, dto: SubmitPaymentDto) {
    const result = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id: orderId, userId } });
      if (!order) throw new NotFoundException('Order not found');
      if (order.status !== OrderStatus.PENDING_PAYMENT) {
        throw new ConflictException(
          `Payment cannot be submitted while the order is ${order.status}.`,
        );
      }
      const existingSubmission = await tx.orderPayment.findFirst({
        where: { orderId, status: OrderPaymentStatus.SUBMITTED },
      });
      if (existingSubmission) {
        throw new ConflictException(
          'A payment is already awaiting review for this order.',
        );
      }

      const amount = new Prisma.Decimal(dto.amount);
      if (!amount.equals(order.total)) {
        throw new BadRequestException(
          `Payment amount must match the order total of ${order.total.toFixed(2)} BDT.`,
        );
      }
      const transitioned = await tx.order.updateMany({
        where: {
          id: orderId,
          userId,
          status: OrderStatus.PENDING_PAYMENT,
        },
        data: {
          status: OrderStatus.PAYMENT_REVIEW,
          paymentStatus: OrderPaymentStatus.SUBMITTED,
        },
      });
      if (!transitioned.count) {
        throw new ConflictException(
          'The order changed while submitting payment. Refresh the order and try again.',
        );
      }
      const payment = await tx.orderPayment.create({
        data: {
          orderId,
          method: order.paymentMethod,
          transactionId: dto.transactionId.trim(),
          payerPhone: dto.payerPhone.trim(),
          amount,
          status: OrderPaymentStatus.SUBMITTED,
        },
      });
      const updatedOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          events: {
            create: {
              status: OrderStatus.PAYMENT_REVIEW,
              message: 'Payment details submitted and awaiting admin review.',
              createdById: userId,
            },
          },
        },
      });
      return { payment, order: updatedOrder };
    }).catch((error: unknown) => {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'This transaction ID has already been submitted. Check it and use the correct transaction ID.',
        );
      }
      throw error;
    });

    return ResponseHelper.created(
      result,
      'Payment submitted. Shop Now will review it and notify you before preparing delivery.',
    );
  }

  async listMine(userId: string, query: OrderListQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentStatus: true,
          paymentMethod: true,
          total: true,
          currencyCode: true,
          createdAt: true,
          items: {
            select: {
              productName: true,
              variantName: true,
              imageUrl: true,
              quantity: true,
              unitPrice: true,
              lineTotal: true,
            },
          },
        },
      }),
      this.prisma.order.count({ where: { userId } }),
    ]);
    return ResponseHelper.paginated(
      orders,
      ResponseHelper.buildPaginationMeta(total, page, limit),
      'Your orders retrieved successfully',
    );
  }

  async getMine(userId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId },
      include: {
        items: true,
        payments: {
          select: {
            id: true,
            method: true,
            status: true,
            transactionId: true,
            payerPhone: true,
            amount: true,
            submittedAt: true,
            reviewedAt: true,
            reviewNote: true,
          },
          orderBy: { submittedAt: 'desc' },
        },
        events: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return ResponseHelper.success(order, 'Order retrieved successfully');
  }

  async cancelMine(userId: string, orderId: string) {
    const order = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.order.findFirst({
        where: { id: orderId, userId },
        include: {
          items: true,
          payments: { select: { status: true } },
        },
      });
      if (!existing) throw new NotFoundException('Order not found');
      if (
        existing.status !== OrderStatus.PENDING_PAYMENT ||
        existing.payments.some((payment) => payment.status === OrderPaymentStatus.SUBMITTED || payment.status === OrderPaymentStatus.CONFIRMED)
      ) {
        throw new ConflictException(
          'This order can no longer be cancelled by the customer. Contact Shop Now support for help.',
        );
      }
      if (existing.stockReleasedAt) {
        throw new ConflictException('The order stock has already been released.');
      }
      const cancelled = await tx.order.updateMany({
        where: {
          id: orderId,
          userId,
          status: OrderStatus.PENDING_PAYMENT,
          stockReleasedAt: null,
        },
        data: {
          status: OrderStatus.CANCELLED,
          stockReleasedAt: new Date(),
        },
      });
      if (!cancelled.count) {
        throw new ConflictException(
          'The order changed while cancelling. Refresh the order and try again.',
        );
      }

      for (const item of existing.items) {
        if (item.variantId) {
          await tx.productVariant.updateMany({
            where: { id: item.variantId },
            data: { stockQuantity: { increment: item.quantity } },
          });
        } else if (item.productId) {
          await tx.product.updateMany({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }
      return tx.order.update({
        where: { id: orderId },
        data: {
          events: {
            create: {
              status: OrderStatus.CANCELLED,
              message: 'Order cancelled by customer; reserved stock released.',
              createdById: userId,
            },
          },
        },
      });
    });
    return ResponseHelper.success(order, 'Order cancelled successfully');
  }

  async listAdmin(query: AdminOrdersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();
    const filters: Prisma.OrderWhereInput[] = [];
    if (query.status) filters.push({ status: query.status });
    if (search) {
      filters.push({
        OR: [
          { orderNumber: { contains: search, mode: 'insensitive' } },
          { recipientName: { contains: search, mode: 'insensitive' } },
          { recipientPhone: { contains: search } },
          { recipientEmail: { contains: search, mode: 'insensitive' } },
          { city: { contains: search, mode: 'insensitive' } },
          { addressLine: { contains: search, mode: 'insensitive' } },
          { user: { is: { name: { contains: search, mode: 'insensitive' } } } },
          { user: { is: { email: { contains: search, mode: 'insensitive' } } } },
        ],
      });
    }
    const where: Prisma.OrderWhereInput = filters.length ? { AND: filters } : {};
    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentStatus: true,
          paymentMethod: true,
          total: true,
          currencyCode: true,
          recipientName: true,
          recipientPhone: true,
          recipientEmail: true,
          city: true,
          addressLine: true,
          createdAt: true,
          user: { select: { id: true, name: true, email: true } },
          items: { select: { productName: true, quantity: true, lineTotal: true } },
        },
      }),
      this.prisma.order.count({ where }),
    ]);
    return ResponseHelper.paginated(
      orders,
      ResponseHelper.buildPaginationMeta(total, page, limit),
      'Orders retrieved successfully',
    );
  }

  async getAdminSummary() {
    const [totalOrders, paidRevenue, awaitingConfirmation, paymentReview, paymentConfirmed, readyForDelivery, cancelled] = await Promise.all([
      this.prisma.order.count(),
      this.prisma.order.aggregate({ where: { paymentStatus: OrderPaymentStatus.CONFIRMED }, _sum: { total: true } }),
      this.prisma.order.count({ where: { status: OrderStatus.PENDING_PAYMENT } }),
      this.prisma.order.count({ where: { status: OrderStatus.PAYMENT_REVIEW } }),
      this.prisma.order.count({ where: { status: OrderStatus.PAYMENT_CONFIRMED } }),
      this.prisma.order.count({ where: { status: OrderStatus.DELIVERY_CONFIRMED } }),
      this.prisma.order.count({ where: { status: OrderStatus.CANCELLED } }),
    ]);
    return ResponseHelper.success({
      totalOrders,
      paidRevenue: paidRevenue._sum.total?.toNumber() ?? 0,
      awaitingConfirmation,
      paymentReview,
      paymentConfirmed,
      readyForDelivery,
      cancelled,
    }, 'Order summary retrieved successfully');
  }

  async getAdmin(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: { select: { id: true, name: true, email: true, phoneNumber: true } },
        items: true,
        payments: { orderBy: { submittedAt: 'desc' } },
        events: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return ResponseHelper.success(order, 'Order retrieved successfully');
  }

  async reviewPayment(adminId: string, orderId: string, dto: ReviewPaymentDto, approved: boolean) {
    const result = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order) throw new NotFoundException('Order not found');
      if (order.status !== OrderStatus.PAYMENT_REVIEW) {
        throw new ConflictException('This order has no payment awaiting review.');
      }
      const payment = await tx.orderPayment.findFirst({
        where: {
          id: dto.paymentId,
          orderId,
          status: OrderPaymentStatus.SUBMITTED,
        },
      });
      if (!payment) throw new NotFoundException('Submitted payment not found');
      const now = new Date();
      const nextOrderStatus = approved
        ? OrderStatus.PAYMENT_CONFIRMED
        : OrderStatus.PENDING_PAYMENT;
      const nextPaymentStatus = approved
        ? OrderPaymentStatus.CONFIRMED
        : OrderPaymentStatus.REJECTED;

      const transitioned = await tx.order.updateMany({
        where: {
          id: orderId,
          status: OrderStatus.PAYMENT_REVIEW,
          paymentStatus: OrderPaymentStatus.SUBMITTED,
        },
        data: {
          status: nextOrderStatus,
          paymentStatus: nextPaymentStatus,
          ...(approved ? { paymentConfirmedAt: now } : {}),
        },
      });
      if (!transitioned.count) {
        throw new ConflictException(
          'The order payment has already been reviewed. Refresh the order.',
        );
      }

      const updatedPayment = await tx.orderPayment.update({
        where: { id: payment.id },
        data: {
          status: nextPaymentStatus,
          reviewedAt: now,
          reviewedById: adminId,
          reviewNote: dto.note,
        },
      });
      const updatedOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          events: {
            create: {
              status: nextOrderStatus,
              message: approved
                ? 'Payment confirmed by Shop Now. The order is cleared for delivery preparation.'
                : `Payment could not be confirmed.${dto.note ? ` ${dto.note}` : ''} Submit a new transaction after checking the details.`,
              createdById: adminId,
            },
          },
        },
      });
      return { order: updatedOrder, payment: updatedPayment };
    });
    return ResponseHelper.success(
      result,
      approved
        ? 'Payment confirmed. Confirm delivery separately when the shipment is ready.'
        : 'Payment rejected. The customer may submit corrected payment details.',
    );
  }

  async confirmCall(adminId: string, orderId: string) {
    const order = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({ where: { id: orderId } });
      if (!existing) throw new NotFoundException('Order not found');
      if (existing.paymentMethod !== OrderPaymentMethod.CALL_CONFIRMATION || existing.status !== OrderStatus.PENDING_PAYMENT) {
        throw new ConflictException('Only pending phone-confirmation orders can be confirmed after a call.');
      }
      const now = new Date();
      const updated = await tx.order.updateMany({
        where: { id: orderId, paymentMethod: OrderPaymentMethod.CALL_CONFIRMATION, status: OrderStatus.PENDING_PAYMENT },
        data: { status: OrderStatus.PAYMENT_CONFIRMED, paymentStatus: OrderPaymentStatus.CONFIRMED, paymentConfirmedAt: now },
      });
      if (!updated.count) throw new ConflictException('The order changed while confirming the call. Refresh the order.');
      return tx.order.update({
        where: { id: orderId },
        data: { events: { create: { status: OrderStatus.PAYMENT_CONFIRMED, message: 'Customer reached by phone. Order confirmed and ready for processing.', createdById: adminId } } },
      });
    });
    return ResponseHelper.success(order, 'Customer call confirmed. The order is ready for processing.');
  }

  async confirmDelivery(adminId: string, orderId: string, note?: string) {
    const order = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({ where: { id: orderId } });
      if (!existing) throw new NotFoundException('Order not found');
      if (
        existing.status !== OrderStatus.PAYMENT_CONFIRMED ||
        existing.paymentStatus !== OrderPaymentStatus.CONFIRMED
      ) {
        throw new ConflictException(
          'Confirm payment before confirming that the order is ready for delivery.',
        );
      }
      const now = new Date();
      const transitioned = await tx.order.updateMany({
        where: {
          id: orderId,
          status: OrderStatus.PAYMENT_CONFIRMED,
          paymentStatus: OrderPaymentStatus.CONFIRMED,
        },
        data: {
          status: OrderStatus.DELIVERY_CONFIRMED,
          deliveryConfirmedAt: now,
        },
      });
      if (!transitioned.count) {
        throw new ConflictException(
          'The order changed while confirming delivery. Refresh the order.',
        );
      }
      return tx.order.update({
        where: { id: orderId },
        data: {
          events: {
            create: {
              status: OrderStatus.DELIVERY_CONFIRMED,
              message: note?.trim() || 'Shop Now confirmed the order and is preparing it for delivery.',
              createdById: adminId,
            },
          },
        },
      });
    });
    return ResponseHelper.success(
      order,
      'Delivery preparation confirmed. Courier booking/tracking can be added when the official Pathao details are ready.',
    );
  }

  private createOrderNumber() {
    const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `SN-${ymd}-${randomBytes(4).toString('hex').toUpperCase()}`;
  }
}
