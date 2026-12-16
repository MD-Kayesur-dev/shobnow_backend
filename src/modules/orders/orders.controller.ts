import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AdminAuth } from '../../common/decorators/admin-auth.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import {
  AdminOrdersQueryDto,
  ConfirmDeliveryDto,
  CreateOrderDto,
  OrderListQueryDto,
  ReviewPaymentDto,
  SubmitPaymentDto,
} from './orders.dto';
import { OrdersService } from './orders.service';

@ApiTags('Orders (authenticated customers)')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get('payment-methods')
  @ApiOperation({ summary: 'List merchant payment methods configured for checkout' })
  paymentMethods() {
    return this.orders.listPaymentMethods();
  }

  @Post()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Place an order and reserve available product stock' })
  create(@CurrentUser() user: { id: string } | null, @Body() dto: CreateOrderDto) {
    return this.orders.create(user?.id ?? null, dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'List your own orders' })
  list(
    @CurrentUser() user: { id: string },
    @Query() query: OrderListQueryDto,
  ) {
    return this.orders.listMine(user.id, query);
  }

  @Get(':orderId')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get your order, payment state, and status timeline' })
  get(
    @CurrentUser() user: { id: string },
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ) {
    return this.orders.getMine(user.id, orderId);
  }

  @Post(':orderId/payment')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Submit a mobile-payment transaction for review' })
  submitPayment(
    @CurrentUser() user: { id: string },
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: SubmitPaymentDto,
  ) {
    return this.orders.submitPayment(user.id, orderId, dto);
  }

  @Post(':orderId/cancel')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel an unpaid order and release reserved stock' })
  cancel(
    @CurrentUser() user: { id: string },
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ) {
    return this.orders.cancelMine(user.id, orderId);
  }
}

@ApiTags('Storefront shipping')
@Controller('shipping')
export class PublicShippingController {
  constructor(private readonly orders: OrdersService) {}

  @Get('config')
  @ApiOperation({ summary: 'Get current delivery threshold and standard delivery fees' })
  config() {
    return this.orders.getDeliveryConfig();
  }
}

@ApiTags('Admin Orders')
@AdminAuth()
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Get live order totals for the admin dashboard' })
  summary() {
    return this.orders.getAdminSummary();
  }

  @Get()
  @ApiOperation({ summary: 'List and filter customer orders' })
  list(@Query() query: AdminOrdersQueryDto) {
    return this.orders.listAdmin(query);
  }

  @Get(':orderId')
  @ApiOperation({ summary: 'Get order details, submitted payments, and timeline' })
  get(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.orders.getAdmin(orderId);
  }

  @Post(':orderId/confirm-payment')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm a submitted payment or reject it with a note' })
  confirmPayment(
    @CurrentUser() admin: { id: string },
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: ReviewPaymentDto,
  ) {
    return this.orders.reviewPayment(admin.id, orderId, dto, true);
  }

  @Post(':orderId/confirm-call')
  @ApiOperation({ summary: 'Confirm a phone-confirmation order after calling the customer' })
  confirmCall(
    @CurrentUser() admin: { id: string },
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ) {
    return this.orders.confirmCall(admin.id, orderId);
  }

  @Post(':orderId/reject-payment')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject submitted payment details; customer may retry' })
  rejectPayment(
    @CurrentUser() admin: { id: string },
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: ReviewPaymentDto,
  ) {
    return this.orders.reviewPayment(admin.id, orderId, dto, false);
  }

  @Post(':orderId/confirm-delivery')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Separately confirm that paid order is ready for delivery' })
  confirmDelivery(
    @CurrentUser() admin: { id: string },
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: ConfirmDeliveryDto,
  ) {
    return this.orders.confirmDelivery(admin.id, orderId, dto.note);
  }
}
