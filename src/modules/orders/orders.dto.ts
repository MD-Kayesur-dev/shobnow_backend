import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDate,
  IsEmail,
  IsEnum,
  IsNumber,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  CouponDiscountType,
  OrderPaymentMethod,
  OrderStatus,
} from '../../../prisma/generated/client';

export class CreateOrderItemDto {
  @IsUUID()
  productId: string;

  @IsOptional()
  @IsUUID()
  variantId?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  quantity: number;
}

export class CreateOrderDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items: CreateOrderItemDto[];

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  recipientName: string;

  @IsString()
  @MinLength(7)
  @MaxLength(20)
  recipientPhone: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  recipientEmail?: string;

  @IsString()
  @MinLength(5)
  @MaxLength(500)
  addressLine: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  city: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  area?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  customerNote?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  couponCode?: string;

  @IsEnum(OrderPaymentMethod)
  paymentMethod: OrderPaymentMethod;
}

export class ValidateCouponDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  subtotal: number;
}

export class CreateCouponDto {
  @IsString() @MinLength(2) @MaxLength(40)
  code: string;

  @IsString() @MinLength(2) @MaxLength(100)
  name: string;

  @IsOptional() @IsString() @MaxLength(300)
  description?: string;

  @IsEnum(CouponDiscountType)
  discountType: CouponDiscountType;

  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01)
  discountValue: number;

  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0)
  minimumOrder?: number;

  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01)
  maximumDiscount?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  usageLimit?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  perUserLimit?: number;

  @IsOptional() @Type(() => Date) @IsDate()
  startsAt?: Date;

  @IsOptional() @Type(() => Date) @IsDate()
  endsAt?: Date;
}

export class UpdateCouponStatusDto {
  @IsBoolean()
  isActive: boolean;
}

export class SubmitPaymentDto {
  @IsString()
  @MinLength(4)
  @MaxLength(100)
  transactionId: string;

  @IsString()
  @MinLength(7)
  @MaxLength(20)
  payerPhone: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;
}

export class ReviewPaymentDto {
  @IsUUID()
  paymentId: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ConfirmDeliveryDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class AdminOrdersQueryDto {
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}

export class OrderListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}
