import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EvidenceStatus, ProductCategoryType, ProductStatus } from '../../../prisma/generated/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotFoundException } from '../../common/exceptions/business.exception';
import { ResponseHelper } from '../../common/helpers/response.helper';
import { generateSlug } from '../../common/helpers/slug.helper';
import { StorageService } from '../../shared/storage/storage.service';
import { GeminiAiService } from './gemini-ai.service';
import { UpsertCosmeticDetailDto, UpsertJewelryDetailDto } from './dto/product-ai.dto';

@Injectable()
export class ProductAiAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly config: ConfigService,
    private readonly gemini: GeminiAiService,
  ) {}

  async getTryOnDashboard() {
    const settings = await this.prisma.aiStudioSetting.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [sessions, recentSessions, completed, failed, generatedImages, savedLooks, triedProducts] = await Promise.all([
      this.prisma.aiTryOnSession.count(),
      this.prisma.aiTryOnSession.count({ where: { createdAt: { gte: since } } }),
      this.prisma.aiTryOnSession.count({ where: { status: 'COMPLETED' } }),
      this.prisma.aiTryOnSession.count({ where: { status: 'FAILED' } }),
      this.prisma.aiGeneratedImage.count({ where: { status: 'READY', deletedAt: null } }),
      this.prisma.userSavedLook.count(),
      this.prisma.aiTryOnSessionProduct.groupBy({ by: ['productId'], _count: { _all: true }, orderBy: { _count: { productId: 'desc' } }, take: 8 }),
    ]);
    const products = triedProducts.length ? await this.prisma.product.findMany({
      where: { id: { in: triedProducts.map((row) => row.productId) } },
      select: { id: true, name: true, slug: true },
    }) : [];
    const productName = new Map(products.map((product) => [product.id, product]));
    return {
      settings: {
        isEnabled: settings.isEnabled,
        supportedCategories: settings.supportedCategories,
        dailyGenerationLimit: settings.dailyGenerationLimit,
        generatedImageRetentionDays: settings.generatedImageRetentionDays,
        updatedAt: settings.updatedAt,
      },
      provider: {
        name: 'Gemini',
        apiKeyConfigured: this.gemini.isConfigured,
        privateProcessingConfirmed: this.config.get<string>('AI_PRIVATE_PROCESSING_CONFIRMED') === 'true',
        model: this.config.get<string>('GEMINI_IMAGE_MODEL', 'gemini-3.1-flash-image'),
      },
      analytics: {
        totalSessions: sessions,
        sessionsLast30Days: recentSessions,
        generatedImages,
        savedLooks,
        completedSessions: completed,
        failedSessions: failed,
        failureRate: sessions ? Math.round((failed / sessions) * 1000) / 10 : 0,
        topProducts: triedProducts.map((row) => ({
          ...(productName.get(row.productId) ?? { id: row.productId, name: 'Unavailable product', slug: '' }),
          tryOnCount: row._count._all,
        })),
      },
    };
  }

  async updateTryOnSettings(input: {
    isEnabled: boolean;
    supportedCategories: string[];
    dailyGenerationLimit: number;
    generatedImageRetentionDays: number;
  }) {
    const settings = await this.prisma.aiStudioSetting.upsert({
      where: { id: 1 },
      create: { id: 1, ...input },
      update: input,
    });
    return ResponseHelper.success({
      isEnabled: settings.isEnabled,
      supportedCategories: settings.supportedCategories,
      dailyGenerationLimit: settings.dailyGenerationLimit,
      generatedImageRetentionDays: settings.generatedImageRetentionDays,
      updatedAt: settings.updatedAt,
    }, 'AI Try-On settings updated');
  }

  async getCosmetic(productId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, isDeleted: false, productCategory: ProductCategoryType.COSMETICS },
      include: {
        cosmeticDetails: true,
        productIngredients: { include: { ingredient: true }, orderBy: { sortOrder: 'asc' } },
        skinCompatibility: { include: { skinType: true } },
        concernCompatibility: { include: { concern: true } },
        contraindications: true,
      },
    });
    if (!product) throw new NotFoundException('Cosmetics product');
    return ResponseHelper.success(product, 'Cosmetics data retrieved');
  }

  async getJewelry(productId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, isDeleted: false, productCategory: ProductCategoryType.JEWELRY },
      include: {
        jewelryDetails: true,
        jewelryMeasurements: { orderBy: { measurementType: 'asc' } },
        jewelrySizeOptions: { orderBy: { label: 'asc' } },
        jewelryMaterials: { include: { material: true } },
        gemstones: { include: { gemstone: true } },
      },
    });
    if (!product) throw new NotFoundException('Jewelry product');
    return ResponseHelper.success(product, 'Jewelry data retrieved');
  }

  async upsertCosmetic(productId: string, dto: UpsertCosmeticDetailDto) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, isDeleted: false },
      select: { id: true, productCategory: true },
    });
    if (!product) throw new NotFoundException('Product');
    if (product.productCategory !== ProductCategoryType.COSMETICS) {
      throw new BadRequestException('Cosmetic metadata can only be attached to a COSMETICS product');
    }

    const detailData = {
      texture: dto.texture,
      skinTypes: dto.skinTypes,
      concerns: dto.concerns,
      benefits: dto.benefits,
      usageInstructions: dto.usageInstructions,
      warnings: dto.warnings,
      ingredientsLabel: dto.ingredientsLabel,
      fragranceFree: dto.fragranceFree,
      alcoholFree: dto.alcoholFree,
      vegan: dto.vegan,
      crueltyFree: dto.crueltyFree,
      volume: dto.volume,
      volumeUnit: dto.volumeUnit,
      shelfLifeMonths: dto.shelfLifeMonths,
    };

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.cosmeticDetail.upsert({
        where: { productId },
        create: { productId, ...detailData },
        update: detailData,
      });

      if (dto.ingredients !== undefined) {
        await tx.productIngredient.deleteMany({ where: { productId } });
        for (const [sortOrder, item] of dto.ingredients.entries()) {
          const baseSlug = generateSlug(item.name) || 'ingredient';
          const slugTaken = await tx.ingredient.findUnique({ where: { slug: baseSlug }, select: { id: true } });
          const ingredient = await tx.ingredient.upsert({
            where: { name: item.name },
            create: {
              name: item.name,
              inciName: item.inciName,
              slug: slugTaken ? `${baseSlug}-${crypto.randomUUID().slice(0, 8)}` : baseSlug,
            },
            update: { ...(item.inciName ? { inciName: item.inciName } : {}) },
          });
          await tx.productIngredient.create({
            data: {
              productId,
              ingredientId: ingredient.id,
              concentration: item.concentration,
              ingredientRole: item.ingredientRole,
              isKeyIngredient: item.isKeyIngredient ?? false,
              sortOrder,
              evidenceStatus: item.evidenceStatus ?? EvidenceStatus.PENDING,
            },
          });
        }
      }

      if (dto.skinCompatibility !== undefined) {
        await tx.productSkinCompatibility.deleteMany({ where: { productId } });
        for (const item of dto.skinCompatibility) {
          const slug = generateSlug(item.name) || 'skin-type';
          const skinType = await tx.skinType.upsert({
            where: { name: item.name },
            create: { name: item.name, slug: `${slug}-${productId.slice(0, 8)}` },
            update: {},
          });
          await tx.productSkinCompatibility.create({
            data: {
              productId,
              skinTypeId: skinType.id,
              compatibility: item.level,
              evidenceStatus: item.evidenceStatus ?? EvidenceStatus.PENDING,
              verifiedAt: item.evidenceStatus === EvidenceStatus.VERIFIED ? new Date() : null,
            },
          });
        }
      }

      if (dto.concernCompatibility !== undefined) {
        await tx.productConcernCompatibility.deleteMany({ where: { productId } });
        for (const item of dto.concernCompatibility) {
          const slug = generateSlug(item.name) || 'skin-concern';
          const concern = await tx.skinConcern.upsert({
            where: { name: item.name },
            create: { name: item.name, slug: `${slug}-${productId.slice(0, 8)}` },
            update: {},
          });
          await tx.productConcernCompatibility.create({
            data: {
              productId,
              concernId: concern.id,
              compatibility: item.level,
              evidenceStatus: item.evidenceStatus ?? EvidenceStatus.PENDING,
              verifiedAt: item.evidenceStatus === EvidenceStatus.VERIFIED ? new Date() : null,
            },
          });
        }
      }

      if (dto.contraindications !== undefined) {
        await tx.productContraindication.deleteMany({ where: { productId } });
        if (dto.contraindications.length) {
          await tx.productContraindication.createMany({
            data: dto.contraindications.map((item) => ({
              productId,
              condition: item.condition,
              note: item.note,
            })),
          });
        }
      }

      return tx.product.findUnique({
        where: { id: productId },
        include: {
          cosmeticDetails: true,
          productIngredients: { include: { ingredient: true }, orderBy: { sortOrder: 'asc' } },
          skinCompatibility: { include: { skinType: true } },
          concernCompatibility: { include: { concern: true } },
          contraindications: true,
        },
      });
    });

    return ResponseHelper.success(result, 'Cosmetics data saved');
  }

  async upsertJewelry(productId: string, dto: UpsertJewelryDetailDto) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, isDeleted: false },
      select: { id: true, productCategory: true },
    });
    if (!product) throw new NotFoundException('Product');
    if (product.productCategory !== ProductCategoryType.JEWELRY) {
      throw new BadRequestException('Jewelry metadata can only be attached to a JEWELRY product');
    }

    const detailData = {
      category: dto.category,
      metalType: dto.metalType,
      metalPurity: dto.metalPurity,
      plating: dto.plating,
      finish: dto.finish,
      style: dto.style,
      gender: dto.gender,
      occasion: dto.occasion,
      careInstructions: dto.careInstructions,
      authenticityNotes: dto.authenticityNotes,
    };

    const result = await this.prisma.$transaction(async (tx) => {
      const detail = await tx.jewelryDetail.upsert({
        where: { productId },
        create: { productId, ...detailData },
        update: detailData,
      });

      if (dto.measurements !== undefined) {
        await tx.jewelryMeasurement.deleteMany({ where: { productId } });
        if (dto.measurements.length) {
          await tx.jewelryMeasurement.createMany({
            data: dto.measurements.map((item) => ({
              productId,
              jewelryDetailId: detail.id,
              variantId: item.variantId,
              measurementType: item.measurementType,
              value: item.value,
              unit: item.unit,
              notes: item.notes,
            })),
          });
        }
      }

      if (dto.sizes !== undefined) {
        await tx.jewelrySizeOption.deleteMany({ where: { productId } });
        if (dto.sizes.length) {
          await tx.jewelrySizeOption.createMany({
            data: dto.sizes.map((item, sortOrder) => ({
              productId,
              jewelryDetailId: detail.id,
              variantId: item.variantId,
              label: item.label,
              value: item.value,
              region: item.region,
              isAvailable: item.isAvailable ?? true,
              sortOrder,
            })),
          });
        }
      }

      if (dto.materials !== undefined) {
        await tx.productJewelryMaterial.deleteMany({ where: { productId } });
        for (const item of dto.materials) {
          const material = await tx.jewelryMaterial.upsert({
            where: { name: item.name },
            create: { name: item.name, type: item.type },
            update: item.type ? { type: item.type } : {},
          });
          await tx.productJewelryMaterial.create({
            data: {
              productId,
              jewelryDetailId: detail.id,
              materialId: material.id,
              percentage: item.percentage,
              isMainMaterial: item.isMainMaterial ?? false,
            },
          });
        }
      }

      if (dto.gemstones !== undefined) {
        await tx.productGemstone.deleteMany({ where: { productId } });
        for (const item of dto.gemstones) {
          const gemstone = await tx.gemstone.upsert({
            where: { name: item.name },
            create: { name: item.name },
            update: {},
          });
          await tx.productGemstone.create({
            data: {
              productId,
              jewelryDetailId: detail.id,
              gemstoneId: gemstone.id,
              cut: item.cut,
              carat: item.carat,
              color: item.color,
              clarity: item.clarity,
              isLabGrown: item.isLabGrown,
            },
          });
        }
      }

      return tx.product.findUnique({
        where: { id: productId },
        include: {
          jewelryDetails: true,
          jewelryMeasurements: true,
          jewelrySizeOptions: true,
          jewelryMaterials: { include: { material: true } },
          gemstones: { include: { gemstone: true } },
        },
      });
    });

    return ResponseHelper.success(result, 'Jewelry data saved');
  }

  async addTryOnAsset(productId: string, file: Express.Multer.File, assetName?: string, variantId?: string) {
    if (!file) throw new BadRequestException('Jewelry reference image is required');
    const product = await this.prisma.product.findFirst({
      where: { id: productId, isDeleted: false, productCategory: ProductCategoryType.JEWELRY },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Active jewelry product');
    if (variantId) {
      const variant = await this.prisma.productVariant.findFirst({ where: { id: variantId, productId, isActive: true }, select: { id: true } });
      if (!variant) throw new BadRequestException('The selected variant does not belong to this active product');
    }
    const saved = await this.storage.savePrivate(file, `catalog/jewelry/${productId}`);
    try {
      const asset = await this.prisma.jewelryTryOnAsset.create({
        data: {
          productId,
          variantId: variantId ?? null,
          assetName,
          assetUrl: saved.key,
          assetType: 'IMAGE',
          isActive: true,
          isApproved: false,
        },
      });
      return ResponseHelper.created(
        { id: asset.id, productId, assetName: asset.assetName, approvalRequired: true },
        'Private reference image uploaded. Approve it before customers can use try-on.',
      );
    } catch (error) {
      await this.storage.deletePrivate(saved.key);
      throw error;
    }
  }

  async listTryOnAssets(productId: string) {
    const rows = await this.prisma.jewelryTryOnAsset.findMany({
      where: { productId },
      select: { id: true, productId: true, assetName: true, assetType: true, isApproved: true, isActive: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    return ResponseHelper.success(rows, 'Jewelry try-on assets retrieved');
  }

  async setTryOnAssetStatus(assetId: string, isApproved: boolean, isActive: boolean) {
    const exists = await this.prisma.jewelryTryOnAsset.findUnique({ where: { id: assetId }, select: { id: true } });
    if (!exists) throw new NotFoundException('Jewelry try-on asset');
    const asset = await this.prisma.jewelryTryOnAsset.update({
      where: { id: assetId },
      data: { isApproved, isActive },
      select: { id: true, productId: true, assetName: true, isApproved: true, isActive: true },
    });
    return ResponseHelper.success(asset, 'Try-on asset status updated');
  }
}
