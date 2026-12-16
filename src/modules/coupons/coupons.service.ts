import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { CouponDiscountType, Prisma } from '../../../prisma/generated/client';
import { ResponseHelper } from '../../common/helpers/response.helper';
import { PrismaService } from '../../prisma/prisma.service';
import { calculateCouponDiscount } from './coupon.util';
import { CreateCouponDto, UpdateCouponStatusDto, ValidateCouponDto } from '../orders/orders.dto';

@Injectable()
export class CouponsService {
  constructor(private readonly prisma: PrismaService) {}

  async validate(dto: ValidateCouponDto, userId?: string) {
    const code = dto.code.trim().toUpperCase();
    const coupon = await this.prisma.coupon.findUnique({ where: { code } });
    if (!coupon) throw new NotFoundException('Coupon code was not found.');
    const subtotal = new Prisma.Decimal(dto.subtotal);
    const discount = calculateCouponDiscount(coupon, subtotal);
    if (userId && coupon.perUserLimit !== null) {
      const priorUses = await this.prisma.order.count({ where: { userId, couponCode: code, status: { not: 'CANCELLED' } } });
      if (priorUses >= coupon.perUserLimit) throw new BadRequestException('You have already used this coupon the maximum number of times.');
    }
    return ResponseHelper.success({
      code,
      name: coupon.name,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      subtotal: subtotal.toNumber(),
      discountAmount: discount.toNumber(),
      totalAfterDiscount: subtotal.sub(discount).toNumber(),
    }, 'Coupon applied successfully.');
  }

  async listAdmin() {
    const coupons = await this.prisma.coupon.findMany({ where: { deletedAt: null }, orderBy: [{ createdAt: 'desc' }] });
    return ResponseHelper.success(coupons, 'Coupons retrieved successfully.');
  }

  async generateCode() {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = `SN-${randomBytes(8).toString('hex').toUpperCase()}`;
      const existing = await this.prisma.coupon.findUnique({ where: { code }, select: { id: true } });
      if (!existing) return ResponseHelper.success({ code }, 'Secure coupon code generated.');
    }
    throw new ConflictException('Could not generate a unique coupon code. Please try again.');
  }

  async create(dto: CreateCouponDto) {
    const code = dto.code.trim().toUpperCase();
    if (dto.discountType === CouponDiscountType.PERCENT && dto.discountValue > 100) {
      throw new BadRequestException('Percentage discounts cannot exceed 100%.');
    }
    if (dto.startsAt && dto.endsAt && dto.endsAt <= dto.startsAt) {
      throw new BadRequestException('Coupon end date must be after its start date.');
    }
    try {
      const coupon = await this.prisma.coupon.create({
        data: {
          code,
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          discountType: dto.discountType,
          discountValue: new Prisma.Decimal(dto.discountValue),
          minimumOrder: new Prisma.Decimal(dto.minimumOrder ?? 0),
          maximumDiscount: dto.maximumDiscount === undefined ? null : new Prisma.Decimal(dto.maximumDiscount),
          usageLimit: dto.usageLimit ?? null,
          perUserLimit: dto.perUserLimit ?? null,
          startsAt: dto.startsAt ?? null,
          endsAt: dto.endsAt ?? null,
        },
      });
      return ResponseHelper.created(coupon, 'Coupon created successfully.');
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('A coupon with this code already exists.');
      throw error;
    }
  }

  async update(id: string, dto: CreateCouponDto) {
    const exists = await this.prisma.coupon.findFirst({ where: { id, deletedAt: null } });
    if (!exists) throw new NotFoundException('Coupon not found.');
    if (dto.discountType === CouponDiscountType.PERCENT && dto.discountValue > 100) {
      throw new BadRequestException('Percentage discounts cannot exceed 100%.');
    }
    if (dto.startsAt && dto.endsAt && dto.endsAt <= dto.startsAt) {
      throw new BadRequestException('Coupon end date must be after its start date.');
    }
    const code = dto.code.trim().toUpperCase();
    try {
      const coupon = await this.prisma.coupon.update({
        where: { id },
        data: {
          code,
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          discountType: dto.discountType,
          discountValue: new Prisma.Decimal(dto.discountValue),
          minimumOrder: new Prisma.Decimal(dto.minimumOrder ?? 0),
          maximumDiscount: dto.maximumDiscount === undefined ? null : new Prisma.Decimal(dto.maximumDiscount),
          usageLimit: dto.usageLimit ?? null,
          perUserLimit: dto.perUserLimit ?? null,
          startsAt: dto.startsAt ?? null,
          endsAt: dto.endsAt ?? null,
        },
      });
      return ResponseHelper.success(coupon, 'Coupon updated successfully.');
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('A coupon with this code already exists.');
      throw error;
    }
  }

  async delete(id: string) {
    const exists = await this.prisma.coupon.findFirst({ where: { id, deletedAt: null } });
    if (!exists) throw new NotFoundException('Coupon not found.');
    const coupon = await this.prisma.coupon.update({ where: { id }, data: { isActive: false, deletedAt: new Date() } });
    return ResponseHelper.success({ id: coupon.id }, 'Coupon deleted successfully.');
  }

  async updateStatus(id: string, dto: UpdateCouponStatusDto) {
    const exists = await this.prisma.coupon.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Coupon not found.');
    const coupon = await this.prisma.coupon.update({ where: { id }, data: { isActive: dto.isActive } });
    return ResponseHelper.success(coupon, 'Coupon status updated successfully.');
  }
}
