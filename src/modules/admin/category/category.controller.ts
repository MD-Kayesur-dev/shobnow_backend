import {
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
import { CategoryService } from './category.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { QueryCategoryDto } from './dto/query-category.dto';
import { AdminAuth } from '../../../common/decorators/admin-auth.decorator';
import { imageUploadOptions } from '../../../shared/storage/multer-image.options';

@ApiTags('(Admin) Categories')
@AdminAuth()
@Controller('admin/categories')
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['name'], properties: {
    name: { type: 'string', example: 'Skincare' },
    isActive: { type: 'boolean', example: true },
    sortOrder: { type: 'integer', example: 1 },
    image: { type: 'string', format: 'binary', description: 'Optional category image' },
  } } })
  @ApiOperation({ summary: 'Create a category with optional image (slug auto-generated)' })
  @ApiResponse({ status: 201, description: 'Category created successfully' })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  @ApiResponse({
    status: 409,
    description: 'Category name or sortOrder already exists',
  })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async create(@Body() dto: CreateCategoryDto, @UploadedFile() image?: Express.Multer.File) {
    return this.categoryService.create(dto, image);
  }

  @Get()
  @ApiOperation({
    summary:
      'List categories with name search, active/inactive filter, and pagination',
  })
  @ApiResponse({
    status: 200,
    description: 'Categories retrieved successfully',
  })
  async findAll(@Query() query: QueryCategoryDto) {
    return this.categoryService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get category by ID with its sub-categories' })
  @ApiParam({ name: 'id', description: 'Category UUID' })
  @ApiResponse({ status: 200, description: 'Category retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Category not found' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoryService.findOne(id);
  }

  @Patch(':id')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: {
    name: { type: 'string' },
    isActive: { type: 'boolean' },
    sortOrder: { type: 'integer' },
    image: { type: 'string', format: 'binary', description: 'Optional replacement category image' },
  } } })
  @ApiOperation({ summary: 'Update a category and optionally replace its image' })
  @ApiParam({ name: 'id', description: 'Category UUID' })
  @ApiResponse({ status: 200, description: 'Category updated successfully' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 404, description: 'Category not found' })
  @ApiResponse({
    status: 409,
    description: 'Category name or sortOrder already exists',
  })
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.categoryService.update(id, dto, image);
  }

  @Delete(':id/permanent')
  @ApiOperation({
    summary:
      'Permanently delete a category only when no sub-categories or products are linked.',
  })
  @ApiParam({ name: 'id', description: 'Category UUID' })
  @ApiResponse({
    status: 200,
    description: 'Category permanently deleted successfully',
  })
  @ApiResponse({ status: 404, description: 'Category not found' })
  @ApiResponse({
    status: 409,
    description:
      'Category cannot be permanently deleted while sub-categories or products are linked to it.',
  })
  async permanentDelete(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoryService.permanentDelete(id);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Soft delete a category. Sub-categories are deactivated.',
  })
  @ApiParam({ name: 'id', description: 'Category UUID' })
  @ApiResponse({
    status: 200,
    description: 'Category soft-deleted successfully',
  })
  @ApiResponse({ status: 404, description: 'Category not found' })
  async softDelete(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoryService.softDelete(id);
  }
}
