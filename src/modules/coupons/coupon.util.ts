import { BadRequestException } from '@nestjs/common';
import { Coupon, CouponDiscountType, Prisma } from '../../../prisma/generated/client';

export const calculateCouponDiscount = (
  coupon: Coupon,
  subtotal: Prisma.Decimal,
  now = new Date(),
) => {
  if (!coupon.isActive) throw new BadRequestException('This coupon is not active.');
  if (coupon.startsAt && coupon.startsAt > now) throw new BadRequestException('This coupon is not active yet.');
  if (coupon.endsAt && coupon.endsAt <= now) throw new BadRequestException('This coupon has expired.');
  if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit) {
    throw new BadRequestException('This coupon has reached its usage limit.');
  }
  if (subtotal.lessThan(coupon.minimumOrder)) {
    throw new BadRequestException(`A minimum order of ৳${coupon.minimumOrder.toFixed(2)} is required for this coupon.`);
  }

  let discount = coupon.discountType === CouponDiscountType.PERCENT
    ? subtotal.mul(coupon.discountValue).div(100)
    : coupon.discountValue;
  if (coupon.maximumDiscount && discount.greaterThan(coupon.maximumDiscount)) discount = coupon.maximumDiscount;
  if (discount.greaterThan(subtotal)) discount = subtotal;
  return discount.toDecimalPlaces(2);
};
