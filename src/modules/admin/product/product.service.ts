import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  CreateProductDto,
  CreateProductMediaDto,
} from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { AdminQueryProductDto, QueryProductDto } from './dto/query-product.dto';
import { ResponseHelper } from '../../../common/helpers/response.helper';
import { ensureUniqueSlug } from '../../../common/helpers/slug.helper';
import {
  AlreadyExistsException,
  ConflictException,
  NotFoundException,
} from '../../../common/exceptions/business.exception';
import { Prisma, ProductStatus } from '../../../../prisma/generated/client';
import { StorageService } from '../../../shared/storage/storage.service';
import { UploadProductMediaDto } from './dto/upload-product-media.dto';
import { UpdateProductMediaDto } from './dto/product-relation.dto';

@Injectable()
export class ProductService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  private async resolveSlug(name: string, excludeId?: string) {
    return ensureUniqueSlug(name, async (slug) => {
      const existing = await this.prisma.product.findFirst({
        where: {
          slug,
          ...(excludeId ? { NOT: { id: excludeId } } : {}),
        },
        select: { id: true },
      });
      return !!existing;
    });
  }

  async addMedia(productId: string, dto: CreateProductMediaDto) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, isDeleted: true },
    });
    if (!product || product.isDeleted) {
      throw new NotFoundException('Product');
    }

    if (dto.variantId) {
      const variant = await this.prisma.productVariant.findFirst({
        where: { id: dto.variantId, productId },
        select: { id: true },
      });
      if (!variant) {
        throw new BadRequestException(
          'variantId must reference a variant belonging to this product',
        );
      }
    }

    const media = await this.prisma.productMedia.create({
      data: {
        productId,
        variantId: dto.variantId,
        imageUrl: dto.imageUrl,
        mediaType: dto.mediaType,
        thumbnailUrl: dto.thumbnailUrl,
        imageRole: dto.imageRole,
        altText: dto.altText,
        isPrimary: dto.isPrimary ?? false,
        sortOrder: dto.sortOrder ?? 0,
      },
    });

    return ResponseHelper.success(media, 'Product media created successfully');
  }

  async addUploadedMedia(
    productId: string,
    dto: UploadProductMediaDto,
    image?: Express.Multer.File,
  ) {
    if (!image) {
      throw new BadRequestException('Choose an image file to upload');
    }

    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, isDeleted: true },
    });
    if (!product || product.isDeleted) {
      throw new NotFoundException('Product');
    }

    if (dto.variantId) {
      const variant = await this.prisma.productVariant.findFirst({
        where: { id: dto.variantId, productId },
        select: { id: true },
      });
      if (!variant) {
        throw new BadRequestException(
          'variantId must reference a variant belonging to this product',
        );
      }
    }

    const existingOrder =
      dto.sortOrder === undefined
        ? undefined
        : await this.prisma.productMedia.findFirst({
            where: { productId, sortOrder: dto.sortOrder },
            select: { id: true },
          });
    if (existingOrder) {
      throw new ConflictException(
        `sortOrder ${dto.sortOrder} is already used by product media ${existingOrder.id}. Choose another order.`,
      );
    }

    const highestOrder =
      dto.sortOrder === undefined
        ? await this.prisma.productMedia.aggregate({
            where: { productId },
            _max: { sortOrder: true },
          })
        : undefined;
    const sortOrder = dto.sortOrder ?? (highestOrder?._max.sortOrder ?? -1) + 1;

    const imageUrl = await this.storage.save(image, 'products');
    try {
      const media = await this.prisma.$transaction(async (tx) => {
        if (dto.isPrimary) {
          await tx.productMedia.updateMany({
            where: { productId, isPrimary: true },
            data: { isPrimary: false },
          });
        }
        return tx.productMedia.create({
          data: {
            productId,
            variantId: dto.variantId,
            imageUrl,
            mediaType: 'IMAGE',
            imageRole: dto.imageRole,
            altText: dto.altText,
            isPrimary: dto.isPrimary ?? false,
            sortOrder,
          },
        });
      });
      return ResponseHelper.success(
        media,
        dto.isPrimary
          ? 'Product image uploaded and set as primary. The previous primary image was unset.'
          : 'Product image uploaded successfully',
      );
    } catch (error) {
      await this.storage.delete(imageUrl);
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'The selected sortOrder or primary image changed during upload. Reload the product media and retry.',
        );
      }
      throw error;
    }
  }

  async listMedia(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, isDeleted: true },
    });
    if (!product || product.isDeleted) throw new NotFoundException('Product');
    const rows = await this.prisma.productMedia.findMany({
      where: { productId },
      orderBy: { sortOrder: 'asc' },
    });
    return ResponseHelper.success(rows, 'Product media retrieved successfully');
  }

  async getMedia(id: string) {
    const row = await this.prisma.productMedia.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Product media');
    return ResponseHelper.success(row, 'Product media retrieved successfully');
  }

  async updateMedia(
    id: string,
    dto: UpdateProductMediaDto,
    replacementImage?: Express.Multer.File,
  ) {
    const current = await this.prisma.productMedia.findUnique({
      where: { id },
    });
    if (!current) throw new NotFoundException('Product media');
    if (dto.sortOrder !== undefined && dto.sortOrder !== current.sortOrder) {
      const conflict = await this.prisma.productMedia.findFirst({
        where: {
          productId: current.productId,
          sortOrder: dto.sortOrder,
          NOT: { id },
        },
        select: { id: true },
      });
      if (conflict) {
        throw new ConflictException(
          `sortOrder ${dto.sortOrder} is already used by product media ${conflict.id}. Choose another order.`,
        );
      }
    }
    const { variantId, imageRole, altText, isPrimary, sortOrder } = dto;
    if (variantId) {
      const variant = await this.prisma.productVariant.findFirst({
        where: { id: variantId, productId: current.productId },
        select: { id: true },
      });
      if (!variant) {
        throw new BadRequestException(
          'variantId must reference a variant belonging to this product',
        );
      }
    }

    const replacementUrl = replacementImage
      ? await this.storage.save(replacementImage, 'products')
      : undefined;
    let row;
    try {
      row = await this.prisma.$transaction(async (tx) => {
        if (isPrimary) {
          await tx.productMedia.updateMany({
            where: {
              productId: current.productId,
              isPrimary: true,
              NOT: { id },
            },
            data: { isPrimary: false },
          });
        }
        return tx.productMedia.update({
          where: { id },
          data: {
            variantId,
            imageRole,
            altText,
            isPrimary,
            sortOrder,
            ...(replacementUrl ? { imageUrl: replacementUrl } : {}),
          },
        });
      });
    } catch (error) {
      if (replacementUrl) await this.storage.delete(replacementUrl);
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'The selected sortOrder or primary image changed during the update. Reload product media and retry.',
        );
      }
      throw error;
    }
    if (replacementUrl) await this.storage.delete(current.imageUrl);
    return ResponseHelper.success(
      row,
      replacementUrl
        ? 'Product image replaced and media updated successfully'
        : 'Product media updated successfully',
    );
  }

  async deleteMedia(id: string) {
    const current = await this.prisma.productMedia.findUnique({
      where: { id },
    });
    if (!current) throw new NotFoundException('Product media');
    await this.prisma.productMedia.delete({ where: { id } });
    await this.storage.delete(current.imageUrl);
    return ResponseHelper.success(
      null,
      'Product media and its uploaded file deleted successfully',
    );
  }

  async create(dto: CreateProductDto) {
    // 1. Validate Category if provided
    if (dto.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });

      if (!category || category.isDeleted) {
        throw new NotFoundException('Category');
      }
    }

    // 2. Validate SubCategory if provided
    if (dto.subCategoryId) {
      const subCategory = await this.prisma.subCategory.findUnique({
        where: { id: dto.subCategoryId },
      });

      if (!subCategory) {
        throw new NotFoundException('SubCategory');
      }

      if (dto.categoryId && subCategory.categoryId !== dto.categoryId) {
        throw new BadRequestException(
          'Selected sub-category does not belong to the selected category',
        );
      }
    }

    // 3. Validate Brand if provided
    if (dto.brandId) {
      const brand = await this.prisma.brand.findUnique({
        where: { id: dto.brandId },
      });

      if (!brand) {
        throw new NotFoundException('Brand');
      }
    }

    // 3. Auto-generate unique slug from name
    const slug = await this.resolveSlug(dto.name);

    // 4. Validate SKU if provided
    if (dto.sku) {
      const existingSku = await this.prisma.product.findUnique({
        where: { sku: dto.sku },
      });

      if (existingSku) {
        throw new AlreadyExistsException(`Product with SKU '${dto.sku}'`);
      }
    }

    // Create only the product row. Child tables have independent endpoints.
    const product = await this.prisma.product.create({
      data: {
        name: dto.name,
        slug,
        shortDescription: dto.shortDescription,
        description: dto.description,
        productType: dto.productType,
        productCategory: dto.productCategory,
        condition: dto.condition,
        authenticityType: dto.authenticityType,
        authenticityVerified: dto.authenticityVerified ?? false,
        countryOfOrigin: dto.countryOfOrigin,
        manufacturer: dto.manufacturer,
        sellerName: dto.sellerName,
        status: dto.status,
        displayType:
          dto.displayType ?? (dto.isFeatured ? 'FEATURED' : 'NORMAL'),
        price: dto.price,
        salePrice: dto.salePrice,
        stock: dto.stock ?? 0,
        sku: dto.sku,
        isFeatured:
          (dto.displayType ?? (dto.isFeatured ? 'FEATURED' : 'NORMAL')) ===
          'FEATURED',
        isActive:
          dto.isActive ??
          (dto.status === ProductStatus.INACTIVE ? false : true),
        categoryId: dto.categoryId,
        subCategoryId: dto.subCategoryId,
        brandId: dto.brandId,
        ...(dto.faq !== undefined ? { faq: dto.faq as unknown as Prisma.InputJsonValue } : {}),
        shippingRequired: dto.shippingRequired ?? true,
        taxable: dto.taxable ?? true,
      },
    });

    return ResponseHelper.created(product, 'Product created successfully');
  }

  /**
   * 1. Public Products List: ONLY returns Active and Published Products
   */
  async findPublic(query: QueryProductDto) {
    const {
      page = 1,
      limit = 10,
      search,
      categoryId,
      subCategoryId,
      brandId,
      productCategory,
      condition,
      authenticityType,
      minPrice,
      maxPrice,
      isFeatured,
      displayType,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = query;

    const skip = (page - 1) * limit;

    // Build where filter: STRICTLY ACTIVE ONLY
    const where: any = {
      isDeleted: false,
      isActive: true,
      status: ProductStatus.ACTIVE,
    };

    if (categoryId) {
      where.categoryId = categoryId;
    }

    if (subCategoryId) {
      where.subCategoryId = subCategoryId;
    }

    if (brandId) {
      where.brandId = brandId;
    }

    if (productCategory) where.productCategory = productCategory;
    if (condition) where.condition = condition;
    if (authenticityType) where.authenticityType = authenticityType;

    if (isFeatured !== undefined) {
      where.isFeatured = isFeatured;
    }

    if (displayType) {
      where.displayType = displayType;
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      where.price = {};
      if (minPrice !== undefined) where.price.gte = minPrice;
      if (maxPrice !== undefined) where.price.lte = maxPrice;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { shortDescription: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
        { brand: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      this.prisma.product.count({ where }),
    ]);

    const meta = ResponseHelper.buildPaginationMeta(total, page, limit);
    return ResponseHelper.paginated(
      products,
      meta,
      'Active products retrieved successfully',
    );
  }

  /**
   * 2. Admin Products List: Can see ALL products (Active, Inactive, Draft, Archived)
   */
  async findAdmin(query: AdminQueryProductDto) {
    const {
      page = 1,
      limit = 10,
      search,
      categoryId,
      subCategoryId,
      brandId,
      productCategory,
      condition,
      authenticityType,
      minPrice,
      maxPrice,
      isFeatured,
      displayType,
      isActive,
      status,
      inventoryStatus,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = query;

    const skip = (page - 1) * limit;

    // Build where filter: Not deleted, but active/inactive according to query
    const where: any = {
      isDeleted: false,
    };

    if (isActive !== undefined) {
      where.isActive = isActive;
    }

    if (status) {
      where.status = status;
    }

    if (inventoryStatus === 'IN_STOCK') where.stock = { gt: 5 };
    if (inventoryStatus === 'LOW_STOCK') where.stock = { gt: 0, lte: 5 };
    if (inventoryStatus === 'OUT_OF_STOCK') where.stock = { lte: 0 };

    if (categoryId) {
      where.categoryId = categoryId;
    }

    if (subCategoryId) {
      where.subCategoryId = subCategoryId;
    }

    if (brandId) {
      where.brandId = brandId;
    }

    if (productCategory) where.productCategory = productCategory;
    if (condition) where.condition = condition;
    if (authenticityType) where.authenticityType = authenticityType;

    if (isFeatured !== undefined) {
      where.isFeatured = isFeatured;
    }

    if (displayType) {
      where.displayType = displayType;
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      where.price = {};
      if (minPrice !== undefined) where.price.gte = minPrice;
      if (maxPrice !== undefined) where.price.lte = maxPrice;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { shortDescription: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
        { brand: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      this.prisma.product.count({ where }),
    ]);

    const meta = ResponseHelper.buildPaginationMeta(total, page, limit);
    return ResponseHelper.paginated(
      products,
      meta,
      'All products retrieved successfully for admin',
    );
  }

  async setupProgress(ids: string[]) {
    const uniqueIds = [...new Set(ids)].slice(0, 100);
    if (!uniqueIds.length) return ResponseHelper.success([], 'Product setup progress retrieved');

    const products = await this.prisma.product.findMany({
      where: { id: { in: uniqueIds }, isDeleted: false },
      select: { id: true, productType: true, productCategory: true, faq: true },
    });
    const productIds = products.map((product) => product.id);
    if (!productIds.length) return ResponseHelper.success([], 'Product setup progress retrieved');

    const [media, variants, attributes, metadata, cosmeticDetails, jewelryDetails] = await Promise.all([
      this.prisma.productMedia.groupBy({ by: ['productId'], where: { productId: { in: productIds } }, _count: { _all: true } }),
      this.prisma.productVariant.groupBy({ by: ['productId'], where: { productId: { in: productIds } }, _count: { _all: true } }),
      this.prisma.productAttribute.groupBy({ by: ['productId'], where: { productId: { in: productIds } }, _count: { _all: true } }),
      this.prisma.productMetadata.findMany({ where: { productId: { in: productIds } }, select: { productId: true } }),
      this.prisma.cosmeticDetail.findMany({ where: { productId: { in: productIds } }, select: { productId: true } }),
      this.prisma.jewelryDetail.findMany({ where: { productId: { in: productIds } }, select: { productId: true } }),
    ]);
    const counts = (rows: Array<{ productId: string; _count: { _all: number } }>) =>
      new Map(rows.map((row) => [row.productId, row._count._all]));
    const mediaCounts = counts(media);
    const variantCounts = counts(variants);
    const attributeCounts = counts(attributes);
    const metadataIds = new Set(metadata.map((row) => row.productId));
    const cosmeticIds = new Set(cosmeticDetails.map((row) => row.productId));
    const jewelryIds = new Set(jewelryDetails.map((row) => row.productId));

    const result = products.map((product) => {
      const steps = [
        { key: 'product', complete: true },
        { key: 'media', complete: (mediaCounts.get(product.id) ?? 0) > 0 },
        { key: 'variants', complete: product.productType !== 'VARIABLE' || (variantCounts.get(product.id) ?? 0) > 0 },
        { key: 'attributes', complete: (attributeCounts.get(product.id) ?? 0) > 0 },
        { key: 'metadata', complete: metadataIds.has(product.id) },
          { key: 'categoryDetails', complete: product.productCategory === 'COSMETICS' ? cosmeticIds.has(product.id) : product.productCategory === 'JEWELRY' ? jewelryIds.has(product.id) : true },
        { key: 'faq', complete: Array.isArray(product.faq) && product.faq.length > 0 },
      ];
      const completed = steps.filter((step) => step.complete).length;
      return { productId: product.id, completedSteps: completed, totalSteps: steps.length, percentage: Math.round((completed / steps.length) * 100), steps };
    });
    return ResponseHelper.success(result, 'Product setup progress retrieved');
  }

  async inventorySummary() {
    const [total, inStock, lowStock, outOfStock] = await Promise.all([
      this.prisma.product.count({ where: { isDeleted: false } }),
      this.prisma.product.count({ where: { isDeleted: false, stock: { gt: 5 } } }),
      this.prisma.product.count({ where: { isDeleted: false, stock: { gt: 0, lte: 5 } } }),
      this.prisma.product.count({ where: { isDeleted: false, stock: { lte: 0 } } }),
    ]);

    return ResponseHelper.success(
      { total, inStock, lowStock, outOfStock },
      'Product inventory summary retrieved successfully',
    );
  }

  /**
   * 3. Public Get Single Product (By ID or Slug): Active Only
   */
  async findOnePublic(idOrSlug: string) {
    const isUUID =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrSlug,
      );

    const product = await this.prisma.product.findFirst({
      where: {
        OR: isUUID
          ? [{ id: idOrSlug }, { slug: idOrSlug }]
          : [{ slug: idOrSlug }],
        isDeleted: false,
        isActive: true,
        status: ProductStatus.ACTIVE,
      },
    });

    if (!product) {
      throw new NotFoundException('Product');
    }

    return ResponseHelper.success(
      product,
      'Product details retrieved successfully',
    );
  }

  /**
   * 4. Admin Get Single Product (By ID): Can see regardless of Active status
   */
  async findOneAdmin(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!product || product.isDeleted) {
      throw new NotFoundException('Product');
    }

    return ResponseHelper.success(product, 'Product retrieved successfully');
  }

  /**
   * 5. Update Product (Admin only)
   */
  async update(id: string, dto: UpdateProductDto) {
    // 1. Verify product exists and is not deleted
    const product = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!product || product.isDeleted) {
      throw new NotFoundException('Product');
    }

    // 2. Validate Category if updated
    if (dto.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });

      if (!category || category.isDeleted) {
        throw new NotFoundException('Category');
      }
    }

    // 3. Validate SubCategory if updated
    if (dto.subCategoryId) {
      const subCategory = await this.prisma.subCategory.findUnique({
        where: { id: dto.subCategoryId },
      });

      if (!subCategory) {
        throw new NotFoundException('SubCategory');
      }

      const targetCategoryId = dto.categoryId || product.categoryId;
      if (targetCategoryId && subCategory.categoryId !== targetCategoryId) {
        throw new BadRequestException(
          'Selected sub-category does not belong to the product category',
        );
      }
    }

    // 4. Validate Brand if updated
    if (dto.brandId) {
      const brand = await this.prisma.brand.findUnique({
        where: { id: dto.brandId },
      });

      if (!brand) {
        throw new NotFoundException('Brand');
      }
    }

    // 4. Auto-regenerate slug when name changes
    const slug =
      dto.name && dto.name !== product.name
        ? await this.resolveSlug(dto.name, id)
        : undefined;

    // 5. Validate SKU if updated
    if (dto.sku && dto.sku !== product.sku) {
      const existingSku = await this.prisma.product.findFirst({
        where: {
          sku: dto.sku,
          NOT: { id },
        },
      });

      if (existingSku) {
        throw new AlreadyExistsException(`Product with SKU '${dto.sku}'`);
      }
    }

    // Update only the product row; related data is changed through its own routes.
    const updatedProduct = await this.prisma.product.update({
      where: { id },
      data: {
        name: dto.name,
        ...(slug ? { slug } : {}),
        shortDescription: dto.shortDescription,
        description: dto.description,
        productType: dto.productType,
        productCategory: dto.productCategory,
        condition: dto.condition,
        authenticityType: dto.authenticityType,
        authenticityVerified: dto.authenticityVerified,
        countryOfOrigin: dto.countryOfOrigin,
        manufacturer: dto.manufacturer,
        sellerName: dto.sellerName,
        status: dto.status,
        displayType:
          dto.displayType ??
          (dto.isFeatured !== undefined
            ? dto.isFeatured
              ? 'FEATURED'
              : 'NORMAL'
            : undefined),
        price: dto.price,
        salePrice: dto.salePrice,
        stock: dto.stock,
        sku: dto.sku,
        isFeatured:
          dto.displayType !== undefined
            ? dto.displayType === 'FEATURED'
            : dto.isFeatured,
        isActive:
          dto.isActive ??
          (dto.status === ProductStatus.ACTIVE
            ? true
            : dto.status === ProductStatus.INACTIVE
              ? false
              : undefined),
        categoryId: dto.categoryId,
        subCategoryId: dto.subCategoryId,
        brandId: dto.brandId,
        ...(dto.faq !== undefined ? { faq: dto.faq as unknown as Prisma.InputJsonValue } : {}),
        shippingRequired: dto.shippingRequired,
        taxable: dto.taxable,
      },
    });

    return ResponseHelper.success(
      updatedProduct,
      'Product updated successfully',
    );
  }

  /**
   * 6. Soft Delete Product (Admin only)
   */
  async remove(id: string) {
    // 1. Verify product exists and is not deleted
    const product = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!product || product.isDeleted) {
      throw new NotFoundException('Product');
    }

    // 2. Soft delete product
    await this.prisma.product.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
      },
    });

    return ResponseHelper.success(null, 'Product soft-deleted successfully');
  }
}
