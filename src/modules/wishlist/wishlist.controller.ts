import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AddWishlistItemDto, WishlistQueryDto } from './wishlist.dto';
import { WishlistService } from './wishlist.service';

@ApiTags('Wishlist (authenticated customers)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('wishlist/items')
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}

  @Post()
  @ApiOperation({ summary: 'Save an active storefront product to your wishlist' })
  @ApiResponse({ status: 201, description: 'Product saved; repeated adds are idempotent' })
  async add(
    @CurrentUser() user: { id: string },
    @Body() dto: AddWishlistItemDto,
  ) {
    return this.wishlist.add(user.id, dto.productId);
  }

  @Get()
  @ApiOperation({ summary: 'List your wishlist with product details and pagination' })
  async list(
    @CurrentUser() user: { id: string },
    @Query() query: WishlistQueryDto,
  ) {
    return this.wishlist.list(user.id, query);
  }

  @Delete(':productId')
  @ApiOperation({ summary: 'Remove a product from your wishlist' })
  @ApiResponse({ status: 404, description: 'Wishlist item not found for this user' })
  async remove(
    @CurrentUser() user: { id: string },
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.wishlist.remove(user.id, productId);
  }
}
