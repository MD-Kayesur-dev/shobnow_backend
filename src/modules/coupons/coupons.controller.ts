import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AdminAuth } from '../../common/decorators/admin-auth.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CouponsService } from './coupons.service';
import { CreateCouponDto, UpdateCouponStatusDto, ValidateCouponDto } from '../orders/orders.dto';

@ApiTags('Coupons')
@Controller('coupons')
export class CouponsController {
  constructor(private readonly coupons: CouponsService) {}

  @Post('validate')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Validate a coupon code and calculate its discount for a cart subtotal' })
  validate(@CurrentUser() user: { id: string }, @Body() dto: ValidateCouponDto) { return this.coupons.validate(dto, user.id); }
}

@ApiTags('Admin Coupons')
@AdminAuth()
@Controller('admin/coupons')
export class AdminCouponsController {
  constructor(private readonly coupons: CouponsService) {}

  @Get()
  @ApiOperation({ summary: 'List coupons in the admin dashboard' })
  list() { return this.coupons.listAdmin(); }

  @Post('generate-code')
  @ApiOperation({ summary: 'Generate a cryptographically random coupon code' })
  generateCode() { return this.coupons.generateCode(); }

  @Post()
  @ApiOperation({ summary: 'Create a coupon code' })
  create(@Body() dto: CreateCouponDto) { return this.coupons.create(dto); }

  @Put(':couponId')
  @ApiOperation({ summary: 'Update a coupon' })
  update(@Param('couponId', ParseUUIDPipe) id: string, @Body() dto: CreateCouponDto) {
    return this.coupons.update(id, dto);
  }

  @Delete(':couponId')
  @ApiOperation({ summary: 'Delete a coupon from the active coupon list' })
  delete(@Param('couponId', ParseUUIDPipe) id: string) {
    return this.coupons.delete(id);
  }

  @Patch(':couponId/status')
  @ApiOperation({ summary: 'Activate or deactivate a coupon' })
  updateStatus(@Param('couponId', ParseUUIDPipe) id: string, @Body() dto: UpdateCouponStatusDto) {
    return this.coupons.updateStatus(id, dto);
  }
}
