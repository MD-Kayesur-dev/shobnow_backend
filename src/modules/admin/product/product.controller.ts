import {
  Body,
  BadRequestException,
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
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ProductService } from './product.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { AdminQueryProductDto, QueryProductDto } from './dto/query-product.dto';
import { AdminAuth } from '../../../common/decorators/admin-auth.decorator';
import { imageUploadOptions } from '../../../shared/storage/multer-image.options';
import { UploadProductMediaDto } from './dto/upload-product-media.dto';
import { UpdateProductMediaDto } from './dto/product-relation.dto';

@ApiTags('(Admin) Products')
@AdminAuth()
@Controller('admin/products')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Create only the product table row; add related records through their own routes',
  })
  @ApiResponse({
    status: 201,
    description:
      'Product created successfully without variants, media, attributes, or options',
  })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  @ApiResponse({
    status: 404,
    description: 'Category, SubCategory, or Brand not found',
  })
  @ApiResponse({ status: 409, description: 'Product SKU already exists' })
  async create(@Body() dto: CreateProductDto) {
    return this.productService.create(dto);
  }

  @Post(':id/media')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Upload a product image file and attach it to the product',
  })
  @ApiParam({ name: 'id', description: 'Product UUID' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['image'],
      properties: {
        image: {
          type: 'string',
          format: 'binary',
          description: 'Product image (JPEG, PNG, WebP, or SVG; max 2 MB)',
        },
        variantId: { type: 'string', format: 'uuid' },
        imageRole: {
          type: 'string',
          enum: [
            'FRONT',
            'BACK',
            'SIDE',
            'DETAIL',
            'CLOSE_UP',
            'PACKAGING',
            'WORN_VIEW',
            'SCALE_REFERENCE',
          ],
        },
        altText: { type: 'string' },
        isPrimary: { type: 'boolean', default: false },
        sortOrder: {
          type: 'integer',
          minimum: 0,
          description:
            'Must be unique for this product. If omitted, the next order is assigned automatically.',
        },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Product image uploaded and saved' })
  @ApiResponse({
    status: 400,
    description: 'Variant does not belong to product',
  })
  @ApiResponse({ status: 404, description: 'Product not found' })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async addMedia(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UploadProductMediaDto,
    @UploadedFile() image: Express.Multer.File,
  ) {
    return this.productService.addUploadedMedia(id, dto, image);
  }

  @Get(':id/media')
  @ApiOperation({ summary: 'List media rows for one product' })
  async listMedia(@Param('id', ParseUUIDPipe) id: string) {
    return this.productService.listMedia(id);
  }

  @Get()
  @ApiOperation({
    summary: 'List active & published products (admin catalog view)',
  })
  @ApiResponse({
    status: 200,
    description: 'Active products retrieved successfully',
  })
  async findPublic(@Query() query: QueryProductDto) {
    return this.productService.findPublic(query);
  }

  @Get('all')
  @ApiOperation({
    summary:
      'List product table rows only, including inactive & draft; related tables are separate',
  })
  @ApiResponse({
    status: 200,
    description: 'All products retrieved successfully',
  })
  async findAdmin(@Query() query: AdminQueryProductDto) {
    return this.productService.findAdmin(query);
  }

  @Get('inventory-summary')
  @ApiOperation({ summary: 'Get whole-catalog product and inventory totals' })
  @ApiResponse({ status: 200, description: 'Inventory totals retrieved successfully' })
  async inventorySummary() {
    return this.productService.inventorySummary();
  }

  @Get('by-id/:id')
  @ApiOperation({
    summary:
      'Get only the product table row by ID; related data has separate routes',
  })
  @ApiParam({ name: 'id', description: 'Product UUID' })
  @ApiResponse({ status: 200, description: 'Product retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  async findOneAdmin(@Param('id', ParseUUIDPipe) id: string) {
    return this.productService.findOneAdmin(id);
  }

  @Get('setup-progress')
  @ApiOperation({ summary: 'Get setup completion for product UUIDs without embedding related tables in the product list' })
  async setupProgress(@Query('ids') ids?: string) {
    const productIds = (ids ?? '').split(',').map((id) => id.trim()).filter(Boolean);
    if (productIds.length > 100 || productIds.some((id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))) {
      throw new BadRequestException('ids must be a comma-separated list of up to 100 product UUIDs');
    }
    return this.productService.setupProgress(productIds);
  }

  @Get(':idOrSlug')
  @ApiOperation({
    summary: 'Get single active product by ID or slug',
  })
  @ApiParam({
    name: 'idOrSlug',
    description: 'Product UUID or unique slug (e.g. iphone-15-pro-max)',
  })
  @ApiResponse({ status: 200, description: 'Product retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Product not found or inactive' })
  async findOnePublic(@Param('idOrSlug') idOrSlug: string) {
    return this.productService.findOnePublic(idOrSlug);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Update only the product table row; related tables have separate update routes',
  })
  @ApiParam({ name: 'id', description: 'Product UUID' })
  @ApiResponse({ status: 200, description: 'Product updated successfully' })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  @ApiResponse({
    status: 404,
    description: 'Product, Category, or Brand not found',
  })
  @ApiResponse({ status: 409, description: 'Product SKU already exists' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft delete a product by ID' })
  @ApiParam({ name: 'id', description: 'Product UUID' })
  @ApiResponse({
    status: 200,
    description: 'Product soft-deleted successfully',
  })
  @ApiResponse({ status: 404, description: 'Product not found' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.productService.remove(id);
  }
}

@ApiTags('(Admin) Product Media Records')
@AdminAuth()
@Controller('admin/product-media')
export class ProductMediaRecordsController {
  constructor(private readonly productService: ProductService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get one product media row by UUID' })
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return this.productService.getMedia(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Update media metadata and optionally replace the image file by its UUID',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        image: {
          type: 'string',
          format: 'binary',
          description:
            'Optional replacement image (JPEG, PNG, WebP, or SVG; max 2 MB)',
        },
        variantId: { type: 'string', format: 'uuid' },
        imageRole: {
          type: 'string',
          enum: [
            'FRONT',
            'BACK',
            'SIDE',
            'DETAIL',
            'CLOSE_UP',
            'PACKAGING',
            'WORN_VIEW',
            'SCALE_REFERENCE',
          ],
        },
        altText: { type: 'string' },
        isPrimary: { type: 'boolean' },
        sortOrder: { type: 'integer', minimum: 0 },
      },
    },
  })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductMediaDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.productService.updateMedia(id, dto, image);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a media row and its stored image file by UUID',
  })
  async delete(@Param('id', ParseUUIDPipe) id: string) {
    return this.productService.deleteMedia(id);
  }
}
