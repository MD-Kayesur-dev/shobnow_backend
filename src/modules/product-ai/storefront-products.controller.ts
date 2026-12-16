import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { StorefrontProductsQueryDto } from './dto/product-ai.dto';
import { ProductAiService } from './product-ai.service';

@ApiTags('Storefront products (authenticated customers)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('store/products')
export class StorefrontProductsController {
  constructor(private readonly service: ProductAiService) {}

  @Get()
  @ApiOperation({ summary: 'Browse active cosmetics and jewelry; login required' })
  async list(@CurrentUser() user: { id: string }, @Query() query: StorefrontProductsQueryDto) {
    return this.service.listStorefrontProducts(user.id, query);
  }

  @Get(':idOrSlug')
  @ApiOperation({ summary: 'Get complete active product details by UUID or slug; login required' })
  async get(@CurrentUser() user: { id: string }, @Param('idOrSlug') idOrSlug: string) {
    return this.service.getStorefrontProduct(user.id, idOrSlug);
  }
}
