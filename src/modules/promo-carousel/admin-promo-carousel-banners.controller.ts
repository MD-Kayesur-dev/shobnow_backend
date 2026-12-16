import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../../common/decorators/admin-auth.decorator';
import { imageUploadOptions } from '../../shared/storage/multer-image.options';
import { CreatePromoCarouselBannerDto } from './dto/create-promo-carousel-banner.dto';
import { QueryPromoCarouselBannerDto } from './dto/query-promo-carousel-banner.dto';
import { UpdatePromoCarouselBannerDto } from './dto/update-promo-carousel-banner.dto';
import { PromoCarouselBannersService } from './promo-carousel-banners.service';

const bannerUploadSchema = {
  type: 'object' as const,
  required: ['image', 'position'],
  properties: {
    title: { type: 'string', maxLength: 150 },
    subtitle: { type: 'string', maxLength: 300 },
    position: { type: 'integer', enum: [1, 2, 3, 4] },
    sortOrder: { type: 'integer', minimum: 1 },
    status: { type: 'string', enum: ['ACTIVE', 'DRAFT'] },
    targetUrl: { type: 'string', maxLength: 1000 },
    startsAt: { type: 'string', format: 'date-time' },
    endsAt: { type: 'string', format: 'date-time' },
    image: { type: 'string', format: 'binary' },
  },
};

@ApiTags('(Admin) Promotional Carousel')
@AdminAuth()
@Controller('admin/promo-carousel-banners')
export class AdminPromoCarouselBannersController {
  constructor(private readonly service: PromoCarouselBannersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: bannerUploadSchema })
  @ApiOperation({ summary: 'Create an independent promotional carousel slide' })
  @ApiResponse({ status: 201, description: 'Promotional carousel banner created' })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  create(
    @Body() dto: CreatePromoCarouselBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    if (!image) throw new BadRequestException('Choose an image for this promotional carousel slide.');
    return this.service.create(dto, image);
  }

  @Get()
  @ApiOperation({ summary: 'List promotional carousel slides for admin management' })
  findAll(@Query() query: QueryPromoCarouselBannerDto) {
    return this.service.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a promotional carousel slide by ID' })
  @ApiParam({ name: 'id', description: 'Promotional carousel banner UUID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { ...bannerUploadSchema, required: [] } })
  @ApiOperation({ summary: 'Update a slide, replace its image, or change schedule/status' })
  @ApiParam({ name: 'id', description: 'Promotional carousel banner UUID' })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePromoCarouselBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.service.update(id, dto, image);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a promotional carousel slide and its uploaded image' })
  @ApiParam({ name: 'id', description: 'Promotional carousel banner UUID' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(id);
  }
}
