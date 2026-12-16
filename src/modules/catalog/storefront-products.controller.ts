import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CreateProductReviewDto, ProductReviewsQueryDto, StorefrontProductQueryDto } from './storefront-products.dto';
import { StorefrontProductsService } from './storefront-products.service';

@ApiTags('Storefront products')
@Controller('products')
export class StorefrontProductsController {
  constructor(private readonly service: StorefrontProductsService) {}

  @Get('filter-options')
  @ApiOperation({ summary: 'List published-product categories, subcategories, and brands for storefront filters' })
  filterOptions() { return this.service.filterOptions(); }

  @Get()
  @ApiOperation({ summary: 'List published products with catalog filters and pagination' })
  list(@Query() query: StorefrontProductQueryDto) { return this.service.list(query); }

  @Get('reviews/recent')
  @ApiOperation({ summary: 'List recent reviews for published products for storefront display' })
  recentReviews() { return this.service.listRecentReviews(); }

  @Get(':productId/reviews')
  @ApiOperation({ summary: 'List published product reviews' })
  reviews(@Param('productId', ParseUUIDPipe) productId: string, @Query() query: ProductReviewsQueryDto) {
    return this.service.listReviews(productId, query);
  }

  @Post(':productId/reviews')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Review a product after confirmed delivery (one review per user/product)' })
  addReview(@CurrentUser() user: { id: string }, @Param('productId', ParseUUIDPipe) productId: string, @Body() dto: CreateProductReviewDto) {
    return this.service.addReview(productId, user.id, dto);
  }

  @Get(':idOrSlug')
  @ApiOperation({ summary: 'Get published product details by UUID or slug' })
  get(@Param('idOrSlug') idOrSlug: string) { return this.service.get(idOrSlug); }
}

@ApiTags('Product reviews')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('product-reviews')
export class ProductReviewsController {
  constructor(private readonly service: StorefrontProductsService) {}

  @Patch(':reviewId')
  @ApiOperation({ summary: 'Update your own product review' })
  update(@CurrentUser() user: { id: string }, @Param('reviewId', ParseUUIDPipe) reviewId: string, @Body() dto: CreateProductReviewDto) {
    return this.service.updateReview(reviewId, user.id, dto);
  }
}
