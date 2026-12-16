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
import { SubCategoryService } from './sub-category.service';
import { CreateSubCategoryDto } from './dto/create-sub-category.dto';
import { UpdateSubCategoryDto } from './dto/update-sub-category.dto';
import { QuerySubCategoryDto } from './dto/query-sub-category.dto';
import { AdminAuth } from '../../../common/decorators/admin-auth.decorator';
import { imageUploadOptions } from '../../../shared/storage/multer-image.options';

@ApiTags('(Admin) SubCategories')
@AdminAuth()
@Controller('admin/sub-categories')
export class SubCategoryController {
  constructor(private readonly subCategoryService: SubCategoryService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['name', 'categoryId'],
      properties: {
        name: { type: 'string', example: 'Smartphones' },
        categoryId: {
          type: 'string',
          format: 'uuid',
          example: 'd2ea8cec-8687-4759-8bab-cf7145edd7f0',
        },
        isActive: { type: 'boolean', example: true },
        sortOrder: {
          type: 'integer',
          example: 1,
          description:
            'Optional unique order within category (auto serial if omitted)',
        },
        image: {
          type: 'string',
          format: 'binary',
          description: 'Sub-category image',
        },
      },
    },
  })
  @ApiOperation({
    summary: 'Create a sub-category with optional image upload',
  })
  @ApiResponse({
    status: 201,
    description: 'Sub-category created successfully',
  })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  @ApiResponse({ status: 404, description: 'Parent category not found' })
  @ApiResponse({
    status: 409,
    description: 'Sub-category name or sortOrder already exists',
  })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async create(
    @Body() dto: CreateSubCategoryDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.subCategoryService.create(dto, image);
  }

  @Get()
  @ApiOperation({
    summary:
      'List sub-categories with search, active/inactive filter, and pagination',
  })
  @ApiResponse({
    status: 200,
    description: 'Sub-categories retrieved successfully',
  })
  async findAll(@Query() query: QuerySubCategoryDto) {
    return this.subCategoryService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get sub-category by ID' })
  @ApiParam({ name: 'id', description: 'Sub-category UUID' })
  @ApiResponse({
    status: 200,
    description: 'Sub-category retrieved successfully',
  })
  @ApiResponse({ status: 404, description: 'Sub-category not found' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.subCategoryService.findOne(id);
  }

  @Patch(':id')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', example: 'Smartphones' },
        categoryId: {
          type: 'string',
          format: 'uuid',
          example: 'd2ea8cec-8687-4759-8bab-cf7145edd7f0',
        },
        isActive: { type: 'boolean', example: true },
        sortOrder: {
          type: 'integer',
          example: 1,
          description: 'Optional unique order within category',
        },
        image: {
          type: 'string',
          format: 'binary',
          description: 'New sub-category image (replaces existing)',
        },
      },
    },
  })
  @ApiOperation({
    summary: 'Update a sub-category with optional image upload',
  })
  @ApiParam({ name: 'id', description: 'Sub-category UUID' })
  @ApiResponse({
    status: 200,
    description: 'Sub-category updated successfully',
  })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({
    status: 404,
    description: 'Sub-category or parent category not found',
  })
  @ApiResponse({
    status: 409,
    description: 'Duplicate sub-category name or sortOrder',
  })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubCategoryDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.subCategoryService.update(id, dto, image);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Permanently delete a sub-category' })
  @ApiParam({ name: 'id', description: 'Sub-category UUID' })
  @ApiResponse({
    status: 200,
    description: 'Sub-category deleted successfully',
  })
  @ApiResponse({
    status: 400,
    description:
      'Invalid sub-category ID. Provide the Sub-category UUID, not its image URL or slug.',
  })
  @ApiResponse({ status: 404, description: 'Sub-category not found' })
  @ApiResponse({
    status: 409,
    description:
      'Sub-category cannot be deleted while products are assigned to it.',
  })
  async remove(
    @Param(
      'id',
      new ParseUUIDPipe({
        exceptionFactory: () =>
          new BadRequestException(
            'Invalid sub-category ID. Provide the Sub-category UUID from its details response, not its image URL or slug.',
          ),
      }),
    )
    id: string,
  ) {
    return this.subCategoryService.remove(id);
  }
}
