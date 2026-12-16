import { Controller, Get, ParseEnumPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { BannerService } from './banner.service';
import { BannerSortDirection } from './dto/banner-sort-direction.enum';
import { PublicBannerQueryDto } from './dto/public-banner-query.dto';
import { BannerType } from '../../../prisma/generated/client';

@ApiTags('Banners')
@Controller('banners')
export class BannerController {
  constructor(private readonly bannerService: BannerService) {}

  @Get()
  @ApiOperation({
    summary:
      'List all currently eligible ACTIVE banners with type and position; pagination is optional',
  })
  @ApiResponse({ status: 200, description: 'Banners retrieved successfully' })
  async findPublicBanners(@Query() query: PublicBannerQueryDto) {
    return this.bannerService.findPublicBanners(query);
  }

  @Get('middle')
  @ApiOperation({
    summary: 'Get the single active middle homepage banner, or null if none is active',
  })
  @ApiResponse({ status: 200, description: 'Active middle banner retrieved successfully' })
  async findActiveMiddleBanner() {
    return this.bannerService.findActiveMiddleBanner();
  }

  @Get('footer')
  @ApiOperation({ summary: 'Get all active footer banners in position order (positions 1 and 2)' })
  @ApiResponse({ status: 200, description: 'Active footer banners retrieved successfully' })
  async findActiveFooterBanners() {
    return this.bannerService.findActiveTwoSlotBanners(BannerType.FOOTER);
  }

  @Get('last-middle')
  @ApiOperation({ summary: 'Get all active last-middle banners in position order (positions 1 and 2)' })
  @ApiResponse({ status: 200, description: 'Active last-middle banners retrieved successfully' })
  async findActiveLastMiddleBanners() {
    return this.bannerService.findActiveTwoSlotBanners(BannerType.LAST_MIDDLE);
  }

  @Get('homepage')
  @ApiOperation({
    summary:
      'Get active homepage banners grouped by type and sort order (up to 4 primary and 4 secondary)',
  })
  @ApiQuery({
    name: 'sortDirection',
    enum: BannerSortDirection,
    required: false,
    description: 'ASC: lower sortOrder first. DESC: higher sortOrder first.',
  })
  @ApiResponse({ status: 200, description: 'Homepage banners retrieved successfully' })
  async findHomepageBanners(
    @Query(
      'sortDirection',
      new ParseEnumPipe(BannerSortDirection, { optional: true }),
    )
    sortDirection: BannerSortDirection = BannerSortDirection.ASC,
  ) {
    return this.bannerService.findHomepageBanners(sortDirection);
  }
}
