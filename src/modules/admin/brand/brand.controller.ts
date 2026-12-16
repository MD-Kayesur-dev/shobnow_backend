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
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { BrandService } from './brand.service';
import { CreateBrandDto } from './dto/create-brand.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';
import { QueryBrandDto } from './dto/query-brand.dto';
import { AdminAuth } from '../../../common/decorators/admin-auth.decorator';
import { imageUploadOptions } from '../../../shared/storage/multer-image.options';

@ApiTags('(Admin) Brands')
@AdminAuth()
@Controller('admin/brands')
export class BrandController {
  constructor(private readonly brandService: BrandService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', example: 'Apple' },
        country: { type: 'string', example: 'United States' },
        website: { type: 'string', example: 'https://www.apple.com' },
        description: {
          type: 'string',
          example: 'Consumer electronics and software brand.',
        },
        verificationStatus: {
          type: 'string',
          enum: ['VERIFIED', 'UNVERIFIED'],
          default: 'UNVERIFIED',
        },
        isActive: { type: 'boolean', example: true },
        logo: {
          type: 'string',
          format: 'binary',
          description: 'Brand logo image',
        },
      },
    },
  })
  @ApiOperation({
    summary: 'Create a brand with optional logo upload (slug auto-generated)',
  })
  @ApiResponse({ status: 201, description: 'Brand created successfully' })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  @ApiResponse({ status: 409, description: 'Brand name already exists' })
  @UseInterceptors(FileInterceptor('logo', imageUploadOptions))
  async create(
    @Body() dto: CreateBrandDto,
    @UploadedFile() logo?: Express.Multer.File,
  ) {
    return this.brandService.create(dto, logo);
  }

  @Get()
  @ApiOperation({
    summary:
      'List brands with name search, active/inactive filter, and pagination',
  })
  @ApiResponse({ status: 200, description: 'Brands retrieved successfully' })
  async findAll(@Query() query: QueryBrandDto) {
    return this.brandService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get brand by ID' })
  @ApiParam({ name: 'id', description: 'Brand UUID' })
  @ApiResponse({ status: 200, description: 'Brand retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Brand not found' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.brandService.findOne(id);
  }

  @Patch(':id')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', example: 'Apple' },
        country: { type: 'string', example: 'United States' },
        website: { type: 'string', example: 'https://www.apple.com' },
        description: {
          type: 'string',
          example: 'Consumer electronics and software brand.',
        },
        verificationStatus: {
          type: 'string',
          enum: ['VERIFIED', 'UNVERIFIED'],
        },
        isActive: { type: 'boolean', example: true },
        logo: {
          type: 'string',
          format: 'binary',
          description: 'New brand logo image (replaces existing)',
        },
      },
    },
  })
  @ApiOperation({
    summary:
      'Update a brand with optional logo upload (slug auto-updated from name)',
  })
  @ApiParam({ name: 'id', description: 'Brand UUID' })
  @ApiResponse({ status: 200, description: 'Brand updated successfully' })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  @ApiResponse({ status: 404, description: 'Brand not found' })
  @ApiResponse({ status: 409, description: 'Brand name already exists' })
  @UseInterceptors(FileInterceptor('logo', imageUploadOptions))
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBrandDto,
    @UploadedFile() logo?: Express.Multer.File,
  ) {
    return this.brandService.update(id, dto, logo);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Permanently delete a brand' })
  @ApiParam({ name: 'id', description: 'Brand UUID' })
  @ApiResponse({ status: 200, description: 'Brand deleted successfully' })
  @ApiResponse({
    status: 400,
    description:
      'Invalid brand ID. Provide the Brand UUID from the brand details response, not its logo URL.',
  })
  @ApiResponse({ status: 404, description: 'Brand not found' })
  @ApiResponse({
    status: 409,
    description:
      'Brand cannot be deleted while products are assigned to it. Reassign the products first.',
  })
  async remove(
    @Param(
      'id',
      new ParseUUIDPipe({
        exceptionFactory: () =>
          new BadRequestException(
            'Invalid brand ID. Provide the Brand UUID from the brand details response, not its logo URL.',
          ),
      }),
    )
    id: string,
  ) {
    return this.brandService.remove(id);
  }
}
