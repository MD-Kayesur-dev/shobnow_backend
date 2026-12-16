import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { BannerType } from '../../../prisma/generated/client';
import { AdminAuth } from '../../common/decorators/admin-auth.decorator';
import { imageUploadOptions } from '../../shared/storage/multer-image.options';
import { BannerService } from './banner.service';
import { CreateBannerDto } from './dto/create-banner.dto';
import { CreateSecondaryBannerDto } from './dto/create-secondary-banner.dto';
import { QueryBannerDto } from './dto/query-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import { UpdateSecondaryBannerDto } from './dto/update-secondary-banner.dto';
import { CreateMiddleBannerDto } from './dto/create-middle-banner.dto';
import { UpdateMiddleBannerDto } from './dto/update-middle-banner.dto';
import { CreateTwoSlotBannerDto } from './dto/create-two-slot-banner.dto';
import { UpdateTwoSlotBannerDto } from './dto/update-two-slot-banner.dto';

const bannerUploadSchema = {
  type: 'object' as const,
  required: ['image'],
  properties: {
    title: { type: 'string', example: 'Black Friday Sale' },
    subtitle: { type: 'string', example: 'Up to 40% off selected products' },
    position: { type: 'integer', enum: [1, 2, 3, 4], example: 1 },
    sortOrder: { type: 'integer', minimum: 1, example: 1 },
    status: { type: 'string', enum: ['ACTIVE', 'DRAFT'], default: 'ACTIVE' },
    targetUrl: { type: 'string', example: '/collections/black-friday' },
    startsAt: { type: 'string', format: 'date-time' },
    endsAt: { type: 'string', format: 'date-time' },
    image: { type: 'string', format: 'binary' },
  },
};

const secondaryBannerUploadSchema = {
  type: 'object' as const,
  required: ['image'],
  properties: {
    title: { type: 'string', example: 'Black Friday Sale' },
    subtitle: { type: 'string', example: 'Up to 40% off selected products' },
    position: { type: 'integer', enum: [1, 2, 3, 4], example: 1 },
    sortOrder: { type: 'integer', minimum: 1, example: 1 },
    status: { type: 'string', enum: ['ACTIVE', 'DRAFT'], default: 'ACTIVE' },
    targetUrl: { type: 'string', example: '/collections/black-friday' },
    image: { type: 'string', format: 'binary' },
  },
};

const middleBannerUploadSchema = {
  type: 'object' as const,
  properties: {
    title: { type: 'string', example: 'August Beauty Deals' },
    subtitle: { type: 'string', example: 'Save up to 60% on beauty favorites' },
    status: { type: 'string', enum: ['ACTIVE', 'DRAFT'], default: 'ACTIVE' },
    targetUrl: { type: 'string', example: '/collections/beauty-deals' },
    image: { type: 'string', format: 'binary' },
  },
  required: ['image'],
};

const twoSlotBannerUploadSchema = {
  type: 'object' as const,
  required: ['position', 'image'],
  properties: {
    title: { type: 'string' },
    subtitle: { type: 'string' },
    position: { type: 'integer', enum: [1, 2], example: 1 },
    status: { type: 'string', enum: ['ACTIVE', 'DRAFT'], default: 'ACTIVE' },
    targetUrl: { type: 'string' },
    image: { type: 'string', format: 'binary' },
  },
};

@ApiTags('(Admin) Homepage Banners')
@AdminAuth()
@Controller('admin/banners')
export class AdminBannerController {
  constructor(private readonly bannerService: BannerService) {}

  @Post('primary')
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: bannerUploadSchema })
  @ApiOperation({
    summary:
      'Create a primary carousel banner at a unique position from 1 to 4 (max 4 active)',
  })
  @ApiResponse({ status: 201, description: 'Banner created successfully' })
  @ApiResponse({ status: 400, description: 'Invalid banner data or missing image' })
  @ApiResponse({
    status: 409,
    description:
      'The position is already occupied, the active limit is reached, or no active banner would remain.',
  })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async createPrimary(
    @Body() dto: CreateBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    if (!image) {
      throw new BadRequestException('Banner image is required. Upload an image file.');
    }
    return this.bannerService.create(BannerType.PRIMARY, dto, image);
  }

  @Post('secondary')
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: secondaryBannerUploadSchema })
  @ApiOperation({
    summary:
      'Create a secondary banner at a unique position from 1 to 4 (max 4 active; no schedule fields)',
  })
  @ApiResponse({ status: 201, description: 'Banner created successfully' })
  @ApiResponse({ status: 400, description: 'Invalid banner data or missing image' })
  @ApiResponse({
    status: 409,
    description:
      'The position is already occupied, the active limit is reached, or no active banner would remain.',
  })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async createSecondary(
    @Body() dto: CreateSecondaryBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    if (!image) {
      throw new BadRequestException('Banner image is required. Upload an image file.');
    }
    return this.bannerService.create(BannerType.SECONDARY, dto, image);
  }

  @Post('middle')
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: middleBannerUploadSchema })
  @ApiOperation({
    summary: 'Create a middle homepage banner without position or sort order',
  })
  @ApiResponse({ status: 201, description: 'Middle banner created successfully' })
  @ApiResponse({ status: 400, description: 'Invalid banner data or missing image' })
  @ApiResponse({ status: 409, description: 'An active middle banner already exists' })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async createMiddle(
    @Body() dto: CreateMiddleBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    if (!image) {
      throw new BadRequestException('Middle banner image is required. Upload an image file.');
    }
    return this.bannerService.create(BannerType.MIDDLE, dto, image);
  }

  @Post('footer')
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: twoSlotBannerUploadSchema })
  @ApiOperation({ summary: 'Create a footer banner in position 1 or 2; no sort order or schedule' })
  @ApiResponse({ status: 201, description: 'Footer banner created successfully' })
  @ApiResponse({ status: 409, description: 'The selected footer position is already active or both slots are active' })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async createFooter(
    @Body() dto: CreateTwoSlotBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    if (!image) throw new BadRequestException('Footer banner image is required.');
    return this.bannerService.create(BannerType.FOOTER, dto, image);
  }

  @Post('last-middle')
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: twoSlotBannerUploadSchema })
  @ApiOperation({ summary: 'Create a last-middle banner in position 1 or 2; no sort order or schedule' })
  @ApiResponse({ status: 201, description: 'Last-middle banner created successfully' })
  @ApiResponse({ status: 409, description: 'The selected last-middle position is already active or both slots are active' })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async createLastMiddle(
    @Body() dto: CreateTwoSlotBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    if (!image) throw new BadRequestException('Last-middle banner image is required.');
    return this.bannerService.create(BannerType.LAST_MIDDLE, dto, image);
  }

  @Get()
  @ApiOperation({ summary: 'List all homepage banners for admin management' })
  @ApiResponse({ status: 200, description: 'Banners retrieved successfully' })
  async findAll(@Query() query: QueryBannerDto) {
    return this.bannerService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a homepage banner by ID' })
  @ApiParam({ name: 'id', description: 'Banner ID' })
  @ApiResponse({ status: 200, description: 'Banner retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Banner not found' })
  async findOne(@Param('id') id: string) {
    return this.bannerService.findOne(id);
  }

  @Patch('primary/:id')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        subtitle: { type: 'string' },
        status: { type: 'string', enum: ['ACTIVE', 'DRAFT'] },
        targetUrl: { type: 'string' },
        startsAt: { type: 'string', format: 'date-time' },
        endsAt: { type: 'string', format: 'date-time' },
        image: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({ summary: 'Update a primary banner, its status, position, schedule, or image' })
  @ApiParam({ name: 'id', description: 'Banner ID' })
  @ApiResponse({ status: 200, description: 'Primary banner updated successfully' })
  @ApiResponse({ status: 404, description: 'Banner not found' })
  @ApiResponse({
    status: 409,
    description:
      'The requested position is already occupied, the active limit is reached, or this is the last active primary banner.',
  })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async updatePrimary(
    @Param('id') id: string,
    @Body() dto: UpdateBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.bannerService.update(id, dto, image, BannerType.PRIMARY);
  }

  @Patch('secondary/:id')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        subtitle: { type: 'string' },
        position: { type: 'integer', enum: [1, 2, 3, 4] },
        sortOrder: { type: 'integer', minimum: 1 },
        status: { type: 'string', enum: ['ACTIVE', 'DRAFT'] },
        targetUrl: { type: 'string' },
        image: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({ summary: 'Update a secondary banner status, position, or image' })
  @ApiParam({ name: 'id', description: 'Banner ID' })
  @ApiResponse({ status: 200, description: 'Secondary banner updated successfully' })
  @ApiResponse({ status: 404, description: 'Banner not found' })
  @ApiResponse({
    status: 409,
    description:
      'The requested position is already occupied, the active limit is reached, or this is the last active secondary banner.',
  })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async updateSecondary(
    @Param('id') id: string,
    @Body() dto: UpdateSecondaryBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.bannerService.update(id, dto, image, BannerType.SECONDARY);
  }

  @Patch('middle/:id')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        subtitle: { type: 'string' },
        status: { type: 'string', enum: ['ACTIVE', 'DRAFT'] },
        targetUrl: { type: 'string' },
        image: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({ summary: 'Update a middle banner status, text, target URL, or image' })
  @ApiParam({ name: 'id', description: 'Middle Banner ID' })
  @ApiResponse({ status: 200, description: 'Middle banner updated successfully' })
  @ApiResponse({ status: 404, description: 'Banner not found' })
  @ApiResponse({ status: 409, description: 'An active middle banner already exists' })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async updateMiddle(
    @Param('id') id: string,
    @Body() dto: UpdateMiddleBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.bannerService.update(id, dto, image, BannerType.MIDDLE);
  }

  @Patch('footer/:id')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { ...twoSlotBannerUploadSchema, required: [] } })
  @ApiOperation({ summary: 'Update a footer banner position, status, text, target URL, or image' })
  @ApiParam({ name: 'id', description: 'Footer Banner ID' })
  @ApiResponse({ status: 200, description: 'Footer banner updated successfully' })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async updateFooter(
    @Param('id') id: string,
    @Body() dto: UpdateTwoSlotBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.bannerService.update(id, dto, image, BannerType.FOOTER);
  }

  @Patch('last-middle/:id')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { ...twoSlotBannerUploadSchema, required: [] } })
  @ApiOperation({ summary: 'Update a last-middle banner position, status, text, target URL, or image' })
  @ApiParam({ name: 'id', description: 'Last-middle Banner ID' })
  @ApiResponse({ status: 200, description: 'Last-middle banner updated successfully' })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async updateLastMiddle(
    @Param('id') id: string,
    @Body() dto: UpdateTwoSlotBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.bannerService.update(id, dto, image, BannerType.LAST_MIDDLE);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Permanently delete a banner and its stored image' })
  @ApiParam({ name: 'id', description: 'Banner ID' })
  @ApiResponse({ status: 200, description: 'Banner deleted successfully' })
  @ApiResponse({ status: 404, description: 'Banner not found' })
  @ApiResponse({
    status: 409,
    description: 'At least one active banner must remain in the banner group.',
  })
  async remove(@Param('id') id: string) {
    return this.bannerService.remove(id);
  }
}
