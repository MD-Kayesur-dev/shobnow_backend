import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { ResponseHelper } from '../../../common/helpers/response.helper';
import {
  AlreadyExistsException,
  NotFoundException,
} from '../../../common/exceptions/business.exception';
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

@Injectable()
export class ProductRelationsService {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureProduct(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, isDeleted: true },
    });
    if (!product || product.isDeleted) throw new NotFoundException('Product');
  }

  async createVariant(productId: string, dto: CreateProductVariantDto) {
    await this.ensureProduct(productId);
    if (dto.isDefault) {
      await this.prisma.productVariant.updateMany({
        where: { productId, isDefault: true },
        data: { isDefault: false },
      });
    }
    const row = await this.prisma.productVariant.create({
      data: {
        productId,
        variantName: dto.variantName,
        sku: dto.sku,
        color: dto.color,
        size: dto.size,
        weight: dto.weight,
        volume: dto.volume,
        unit: dto.unit,
        sellingPrice: dto.sellingPrice,
        purchasePrice: dto.purchasePrice,
        stockQuantity: dto.stockQuantity ?? 0,
        isDefault: dto.isDefault ?? false,
        isActive: dto.isActive ?? true,
      },
    });
    return ResponseHelper.created(row, 'Product variant created successfully');
  }

  async listVariants(productId: string) {
    await this.ensureProduct(productId);
    const rows = await this.prisma.productVariant.findMany({
      where: { productId },
      orderBy: { id: 'asc' },
    });
    return ResponseHelper.success(
      rows,
      'Product variants retrieved successfully',
    );
  }

  async getVariant(id: string) {
    const row = await this.prisma.productVariant.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Product variant');
    return ResponseHelper.success(
      row,
      'Product variant retrieved successfully',
    );
  }

  async updateVariant(id: string, dto: UpdateProductVariantDto) {
    const current = await this.prisma.productVariant.findUnique({
      where: { id },
    });
    if (!current) throw new NotFoundException('Product variant');
    if (dto.isDefault) {
      await this.prisma.productVariant.updateMany({
        where: { productId: current.productId, isDefault: true, NOT: { id } },
        data: { isDefault: false },
      });
    }
    const row = await this.prisma.productVariant.update({
      where: { id },
      data: dto,
    });
    return ResponseHelper.success(row, 'Product variant updated successfully');
  }

  async deleteVariant(id: string) {
    const current = await this.prisma.productVariant.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!current) throw new NotFoundException('Product variant');
    await this.prisma.productVariant.delete({ where: { id } });
    return ResponseHelper.success(null, 'Product variant deleted successfully');
  }

  async createAttribute(productId: string, dto: CreateProductAttributeDto) {
    await this.ensureProduct(productId);
    const exists = await this.prisma.productAttribute.findFirst({
      where: { productId, name: { equals: dto.name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (exists)
      throw new AlreadyExistsException(`Product attribute '${dto.name}'`);
    const row = await this.prisma.productAttribute.create({
      data: {
        productId,
        name: dto.name,
        value: dto.value,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    return ResponseHelper.created(
      row,
      'Product attribute created successfully',
    );
  }

  async listAttributes(productId: string) {
    await this.ensureProduct(productId);
    const rows = await this.prisma.productAttribute.findMany({
      where: { productId },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    return ResponseHelper.success(
      rows,
      'Product attributes retrieved successfully',
    );
  }

  async getAttribute(id: string) {
    const row = await this.prisma.productAttribute.findUnique({
      where: { id },
    });
    if (!row) throw new NotFoundException('Product attribute');
    return ResponseHelper.success(
      row,
      'Product attribute retrieved successfully',
    );
  }

  async updateAttribute(id: string, dto: UpdateProductAttributeDto) {
    const current = await this.prisma.productAttribute.findUnique({
      where: { id },
    });
    if (!current) throw new NotFoundException('Product attribute');
    if (dto.name && dto.name.toLowerCase() !== current.name.toLowerCase()) {
      const duplicate = await this.prisma.productAttribute.findFirst({
        where: {
          productId: current.productId,
          name: { equals: dto.name, mode: 'insensitive' },
          NOT: { id },
        },
        select: { id: true },
      });
      if (duplicate)
        throw new AlreadyExistsException(`Product attribute '${dto.name}'`);
    }
    const row = await this.prisma.productAttribute.update({
      where: { id },
      data: dto,
    });
    return ResponseHelper.success(
      row,
      'Product attribute updated successfully',
    );
  }

  async deleteAttribute(id: string) {
    const current = await this.prisma.productAttribute.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!current) throw new NotFoundException('Product attribute');
    await this.prisma.productAttribute.delete({ where: { id } });
    return ResponseHelper.success(
      null,
      'Product attribute deleted successfully',
    );
  }

  async createMetadata(productId: string, dto: CreateProductMetadataDto) {
    await this.ensureProduct(productId);
    const exists = await this.prisma.productMetadata.findUnique({
      where: { productId },
      select: { id: true },
    });
    if (exists) {
      throw new AlreadyExistsException(`SEO metadata for product '${productId}'`);
    }
    const row = await this.prisma.productMetadata.create({
      data: { productId, ...dto },
    });
    return ResponseHelper.created(row, 'Product metadata created successfully');
  }

  async getMetadata(productId: string) {
    await this.ensureProduct(productId);
    const row = await this.prisma.productMetadata.findUnique({
      where: { productId },
    });
    return ResponseHelper.success(row, 'Product metadata retrieved successfully');
  }

  async getMetadataById(id: string) {
    const row = await this.prisma.productMetadata.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Product metadata');
    return ResponseHelper.success(row, 'Product metadata retrieved successfully');
  }

  async updateMetadata(id: string, dto: UpdateProductMetadataDto) {
    const current = await this.prisma.productMetadata.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!current) throw new NotFoundException('Product metadata');
    const row = await this.prisma.productMetadata.update({
      where: { id },
      data: dto,
    });
    return ResponseHelper.success(row, 'Product metadata updated successfully');
  }

  async deleteMetadata(id: string) {
    const current = await this.prisma.productMetadata.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!current) throw new NotFoundException('Product metadata');
    await this.prisma.productMetadata.delete({ where: { id } });
    return ResponseHelper.success(null, 'Product metadata deleted successfully');
  }
}
