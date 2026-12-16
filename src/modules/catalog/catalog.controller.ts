import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CatalogService } from './catalog.service';

@ApiTags('Catalog')
@Controller()
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('categories')
  @ApiOperation({ summary: 'List all active, non-deleted categories for the storefront' })
  @ApiResponse({ status: 200, description: 'Categories retrieved successfully' })
  async findCategories() {
    return this.catalogService.findCategories();
  }

  @Get('categories/:categoryId/sub-categories')
  @ApiOperation({ summary: 'List active sub-categories for a category UUID' })
  @ApiParam({ name: 'categoryId', description: 'Parent category UUID' })
  @ApiResponse({ status: 200, description: 'Sub-categories retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Active category not found' })
  async findSubCategories(
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
  ) {
    return this.catalogService.findSubCategories(categoryId);
  }

  @Get('brands')
  @ApiOperation({ summary: 'List all active brands for the storefront' })
  @ApiResponse({ status: 200, description: 'Storefront brands retrieved successfully' })
  async findBrands() {
    return this.catalogService.findBrands();
  }
}
