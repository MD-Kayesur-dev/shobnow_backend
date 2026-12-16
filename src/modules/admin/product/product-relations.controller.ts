import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../../../common/decorators/admin-auth.decorator';
import {
  CreateProductAttributeDto,
  CreateProductVariantDto,
} from './dto/create-product.dto';
import {
  UpdateProductAttributeDto,
  UpdateProductVariantDto,
  CreateProductMetadataDto,
  UpdateProductMetadataDto,
} from './dto/product-relation.dto';
import { ProductRelationsService } from './product-relations.service';

@ApiTags('(Admin) Product Variants')
@AdminAuth()
@Controller('admin/products')
export class ProductVariantsController {
  constructor(private readonly relations: ProductRelationsService) {}

  @Post(':productId/variants')
  @ApiOperation({ summary: 'Create a product variant row' })
  create(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: CreateProductVariantDto,
  ) {
    return this.relations.createVariant(productId, dto);
  }

  @Get(':productId/variants')
  @ApiOperation({ summary: 'List variants belonging to a product' })
  list(@Param('productId', ParseUUIDPipe) productId: string) {
    return this.relations.listVariants(productId);
  }
}

@ApiTags('(Admin) Product Variant Records')
@AdminAuth()
@Controller('admin/product-variants')
export class ProductVariantRecordsController {
  constructor(private readonly relations: ProductRelationsService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get one variant by its UUID' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.relations.getVariant(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update one variant by its UUID' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductVariantDto,
  ) {
    return this.relations.updateVariant(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete one variant by its UUID' })
  delete(@Param('id', ParseUUIDPipe) id: string) {
    return this.relations.deleteVariant(id);
  }
}

@ApiTags('(Admin) Product Attributes')
@AdminAuth()
@Controller('admin/products')
export class ProductAttributesController {
  constructor(private readonly relations: ProductRelationsService) {}

  @Post(':productId/attributes')
  @ApiOperation({ summary: 'Create a product attribute row' })
  create(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: CreateProductAttributeDto,
  ) {
    return this.relations.createAttribute(productId, dto);
  }

  @Get(':productId/attributes')
  @ApiOperation({ summary: 'List attributes belonging to a product' })
  list(@Param('productId', ParseUUIDPipe) productId: string) {
    return this.relations.listAttributes(productId);
  }
}

@ApiTags('(Admin) Product Attribute Records')
@AdminAuth()
@Controller('admin/product-attributes')
export class ProductAttributeRecordsController {
  constructor(private readonly relations: ProductRelationsService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get one attribute by its UUID' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.relations.getAttribute(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update one attribute by its UUID' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductAttributeDto,
  ) {
    return this.relations.updateAttribute(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete one attribute by its UUID' })
  delete(@Param('id', ParseUUIDPipe) id: string) {
    return this.relations.deleteAttribute(id);
  }
}

@ApiTags('(Admin) Product Metadata')
@AdminAuth()
@Controller('admin/products')
export class ProductMetadataController {
  constructor(private readonly relations: ProductRelationsService) {}

  @Post(':productId/metadata')
  @ApiOperation({ summary: 'Create a product SEO metadata row separately' })
  create(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: CreateProductMetadataDto,
  ) {
    return this.relations.createMetadata(productId, dto);
  }

  @Get(':productId/metadata')
  @ApiOperation({ summary: 'Get SEO metadata for a product UUID' })
  get(@Param('productId', ParseUUIDPipe) productId: string) {
    return this.relations.getMetadata(productId);
  }
}

@ApiTags('(Admin) Product Metadata Records')
@AdminAuth()
@Controller('admin/product-metadata')
export class ProductMetadataRecordsController {
  constructor(private readonly relations: ProductRelationsService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get one metadata row by its UUID' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.relations.getMetadataById(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update one metadata row by its UUID' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductMetadataDto,
  ) {
    return this.relations.updateMetadata(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete one metadata row by its UUID' })
  delete(@Param('id', ParseUUIDPipe) id: string) {
    return this.relations.deleteMetadata(id);
  }
}
