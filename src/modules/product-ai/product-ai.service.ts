import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { createHash, randomUUID } from 'crypto';
import {
  JewelryCategory,
  Prisma,
  ProductCategoryType,
  ProductStatus,
  AiSessionMode,
  AiSessionStatus,
  ImageConsentPurpose,
  ImageConsentStatus,
  MediaAssetStatus,
} from '../../../prisma/generated/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../shared/storage/storage.service';
import { ResponseHelper } from '../../common/helpers/response.helper';
import {
  CosmeticSearchDto,
  SaveLookDto,
  SavedLooksQueryDto,
  StorefrontProductsQueryDto,
  TryOnOutfitMode,
  TryOnRequestDto,
} from './dto/product-ai.dto';
import { GeminiAiService } from './gemini-ai.service';
import { sanitizeTryOnImage } from './image-safety.util';

export const PRODUCT_AI_QUEUE = 'product-ai';
export const TRY_ON_JOB = 'jewelry-try-on';
export const AI_CLEANUP_JOB = 'private-image-cleanup';

@Injectable()
export class ProductAiService {
  private readonly logger = new Logger(ProductAiService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly gemini: GeminiAiService,
    private readonly config: ConfigService,
    @InjectQueue(PRODUCT_AI_QUEUE) private readonly queue: Queue,
  ) {}

  async listStorefrontProducts(
    _userId: string,
    query: StorefrontProductsQueryDto,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.ProductWhereInput = {
      status: ProductStatus.ACTIVE,
      isActive: true,
      isDeleted: false,
      ...(query.category ? { productCategory: query.category } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              {
                shortDescription: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              { description: { contains: query.search, mode: 'insensitive' } },
              {
                brand: {
                  name: { contains: query.search, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
    };
    const [products, count] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          slug: true,
          shortDescription: true,
          description: true,
          productType: true,
          productCategory: true,
          condition: true,
          authenticityType: true,
          authenticityVerified: true,
          countryOfOrigin: true,
          manufacturer: true,
          status: true,
          price: true,
          salePrice: true,
          stock: true,
          isFeatured: true,
          displayType: true,
          createdAt: true,
          category: { select: { id: true, name: true, slug: true } },
          subCategory: { select: { id: true, name: true, slug: true } },
          brand: { select: { id: true, name: true, slug: true, logo: true } },
          media: {
            orderBy: { sortOrder: 'asc' },
            select: {
              id: true,
              imageUrl: true,
              thumbnailUrl: true,
              imageRole: true,
              altText: true,
              isPrimary: true,
              sortOrder: true,
            },
          },
          variants: {
            where: { isActive: true },
            select: {
              id: true,
              variantName: true,
              color: true,
              size: true,
              weight: true,
              volume: true,
              unit: true,
              sellingPrice: true,
              stockQuantity: true,
              isDefault: true,
            },
          },
          cosmeticDetails: true,
          productIngredients: {
            orderBy: { sortOrder: 'asc' },
            include: {
              ingredient: {
                select: {
                  name: true,
                  inciName: true,
                  functions: true,
                  allergen: true,
                },
              },
            },
          },
          jewelryDetails: true,
          jewelryMeasurements: true,
          jewelrySizeOptions: true,
          jewelryMaterials: {
            include: { material: { select: { name: true, type: true } } },
          },
          gemstones: { include: { gemstone: { select: { name: true } } } },
          tryOnAssets: {
            where: { isActive: true, isApproved: true },
            select: { id: true, assetName: true, assetType: true },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);
    return ResponseHelper.paginated(
      products,
      ResponseHelper.buildPaginationMeta(count, page, limit),
      'Store products retrieved',
    );
  }

  async getStorefrontProduct(_userId: string, idOrSlug: string) {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrSlug,
      );
    const product = await this.prisma.product.findFirst({
      where: {
        OR: isUuid
          ? [{ id: idOrSlug }, { slug: idOrSlug }]
          : [{ slug: idOrSlug }],
        status: ProductStatus.ACTIVE,
        isActive: true,
        isDeleted: false,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        shortDescription: true,
        description: true,
        productType: true,
        productCategory: true,
        condition: true,
        authenticityType: true,
        authenticityVerified: true,
        countryOfOrigin: true,
        manufacturer: true,
        status: true,
        price: true,
        salePrice: true,
        stock: true,
        isFeatured: true,
        displayType: true,
        createdAt: true,
        category: { select: { id: true, name: true, slug: true } },
        subCategory: { select: { id: true, name: true, slug: true } },
        brand: { select: { id: true, name: true, slug: true, logo: true } },
        media: {
          orderBy: { sortOrder: 'asc' },
          select: {
            id: true,
            imageUrl: true,
            thumbnailUrl: true,
            imageRole: true,
            altText: true,
            isPrimary: true,
            sortOrder: true,
          },
        },
        variants: {
          where: { isActive: true },
          select: {
            id: true,
            variantName: true,
            color: true,
            size: true,
            weight: true,
            volume: true,
            unit: true,
            sellingPrice: true,
            stockQuantity: true,
            isDefault: true,
          },
        },
        attributes: { orderBy: { sortOrder: 'asc' } },
        cosmeticDetails: true,
        productIngredients: {
          orderBy: { sortOrder: 'asc' },
          include: {
            ingredient: {
              select: {
                name: true,
                inciName: true,
                functions: true,
                allergen: true,
              },
            },
          },
        },
        skinCompatibility: {
          include: { skinType: { select: { name: true } } },
        },
        concernCompatibility: {
          include: { concern: { select: { name: true } } },
        },
        contraindications: true,
        jewelryDetails: true,
        jewelryMeasurements: true,
        jewelrySizeOptions: true,
        jewelryMaterials: {
          include: { material: { select: { name: true, type: true } } },
        },
        gemstones: { include: { gemstone: { select: { name: true } } } },
        tryOnAssets: {
          where: { isActive: true, isApproved: true },
          select: { id: true, assetName: true, assetType: true },
        },
      },
    });
    if (!product) throw new NotFoundException('Active product');
    return ResponseHelper.success(product, 'Store product retrieved');
  }

  async searchCosmetics(userId: string, dto: CosmeticSearchDto) {
    const excluded = (dto.excludeIngredients ?? [])
      .map((item) => item.trim())
      .filter(Boolean);
    const tokens = dto.query
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((token) => token.length > 2)
      .slice(0, 12);
    const textOr: Prisma.ProductWhereInput[] = [
      { name: { contains: dto.query, mode: 'insensitive' } },
      { shortDescription: { contains: dto.query, mode: 'insensitive' } },
      { description: { contains: dto.query, mode: 'insensitive' } },
      { metadata: { is: { metaKeywords: { hasSome: tokens } } } },
      { cosmeticDetails: { is: { skinTypes: { hasSome: tokens } } } },
      { cosmeticDetails: { is: { concerns: { hasSome: tokens } } } },
      { cosmeticDetails: { is: { benefits: { hasSome: tokens } } } },
      {
        productIngredients: {
          some: {
            ingredient: { name: { contains: dto.query, mode: 'insensitive' } },
          },
        },
      },
    ];
    const where: Prisma.ProductWhereInput = {
      productCategory: ProductCategoryType.COSMETICS,
      status: ProductStatus.ACTIVE,
      isActive: true,
      isDeleted: false,
      AND: [
        { OR: textOr },
        ...(dto.skinType
          ? [
              {
                cosmeticDetails: {
                  is: { skinTypes: { has: dto.skinType.toLowerCase() } },
                },
              },
            ]
          : []),
        ...(dto.concerns?.length
          ? [
              {
                cosmeticDetails: {
                  is: {
                    concerns: {
                      hasSome: dto.concerns.map((x) => x.toLowerCase()),
                    },
                  },
                },
              },
            ]
          : []),
        ...(excluded.length
          ? excluded.flatMap((term) => [
              {
                productIngredients: {
                  none: {
                    ingredient: {
                      OR: [
                        {
                          name: {
                            contains: term,
                            mode: 'insensitive' as const,
                          },
                        },
                        {
                          inciName: {
                            contains: term,
                            mode: 'insensitive' as const,
                          },
                        },
                      ],
                    },
                  },
                },
              },
              {
                NOT: {
                  cosmeticDetails: {
                    is: {
                      ingredientsLabel: {
                        contains: term,
                        mode: 'insensitive' as const,
                      },
                    },
                  },
                },
              },
            ])
          : []),
      ],
    };

    let semanticIds: string[] = [];
    if (
      this.gemini.isConfigured &&
      this.config.get<string>('AI_SEMANTIC_SEARCH_ENABLED') === 'true'
    ) {
      try {
        const embedding = await this.gemini.embed(dto.query, 'RETRIEVAL_QUERY');
        if (embedding) {
          const vector = `[${embedding.join(',')}]`;
          const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
            SELECT p.id
            FROM product_embeddings e
            INNER JOIN products p ON p.id = e.product_id
            WHERE p.product_type = 'COSMETICS'
              AND p.status = 'ACTIVE' AND p."isActive" = true AND p."isDeleted" = false
              AND e.model = ${this.config.get<string>('GEMINI_EMBEDDING_MODEL', 'gemini-embedding-2')}
              AND e.embedding IS NOT NULL
              AND e.embedding_version = (
                SELECT MAX(latest.embedding_version)
                FROM product_embeddings latest
                WHERE latest.product_id = p.id AND latest.model = e.model
              )
              AND NOT EXISTS (
                SELECT 1 FROM product_ingredients pi
                INNER JOIN ingredients i ON i.id = pi.ingredient_id
                WHERE pi.product_id = p.id AND lower(i.name) = ANY(${excluded.map((x) => x.toLowerCase())}::text[])
              )
            ORDER BY e.embedding <=> ${vector}::vector
            LIMIT 50`;
          semanticIds = rows.map((row) => row.id);
        }
      } catch (error) {
        // Semantic ranking is optional. Do not fail a valid catalog search if AI is unavailable.
        this.logger.warn(
          `Cosmetics semantic ranking unavailable: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      }
    }

    if (semanticIds.length) {
      const filters = where.AND as Prisma.ProductWhereInput[];
      filters[0] = { OR: [...textOr, { id: { in: semanticIds } }] };
    }

    const products = await this.prisma.product.findMany({
      where,
      take: 50,
      include: {
        brand: { select: { id: true, name: true, slug: true, logo: true } },
        media: {
          orderBy: { sortOrder: 'asc' },
          select: {
            id: true,
            imageUrl: true,
            thumbnailUrl: true,
            isPrimary: true,
            altText: true,
          },
        },
        variants: {
          where: { isActive: true },
          select: {
            id: true,
            variantName: true,
            volume: true,
            unit: true,
            sellingPrice: true,
            stockQuantity: true,
          },
        },
        cosmeticDetails: true,
        productIngredients: {
          orderBy: { sortOrder: 'asc' },
          include: {
            ingredient: {
              select: {
                name: true,
                inciName: true,
                functions: true,
                allergen: true,
              },
            },
          },
        },
        skinCompatibility: {
          include: { skinType: { select: { name: true } } },
        },
        concernCompatibility: {
          include: { concern: { select: { name: true } } },
        },
        contraindications: true,
      },
    });

    const semanticOrder = new Map(semanticIds.map((id, index) => [id, index]));
    const scored = products
      .map((product) => {
        const normalized =
          `${product.name} ${product.shortDescription ?? ''} ${product.description ?? ''} ${product.cosmeticDetails?.benefits.join(' ') ?? ''} ${product.cosmeticDetails?.concerns.join(' ') ?? ''} ${product.cosmeticDetails?.skinTypes.join(' ') ?? ''} ${product.productIngredients.map((x) => x.ingredient.name).join(' ')}`.toLowerCase();
        const lexical = tokens.reduce(
          (score, token) => score + (normalized.includes(token) ? 1 : 0),
          0,
        );
        const semantic = semanticOrder.has(product.id)
          ? 1 - semanticOrder.get(product.id)! / Math.max(semanticIds.length, 1)
          : 0;
        const compatibility =
          dto.skinType &&
          product.cosmeticDetails?.skinTypes.some(
            (x) => x.toLowerCase() === dto.skinType!.toLowerCase(),
          )
            ? 2
            : 0;
        return { product, score: lexical + semantic * 2 + compatibility };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, dto.limit ?? 10);

    const session = await this.prisma.aiRecommendationSession.create({
      data: {
        userId,
        mode: AiSessionMode.COSMETIC_RECOMMENDATION,
        query: dto.query,
        filters: {
          skinType: dto.skinType,
          concerns: dto.concerns ?? [],
          excludedIngredients: excluded,
        },
        provider: semanticIds.length
          ? 'gemini-embedding-2+postgres-pgvector'
          : 'postgres-catalog-search',
        model: semanticIds.length
          ? this.config.get<string>(
              'GEMINI_EMBEDDING_MODEL',
              'gemini-embedding-2',
            )
          : null,
        status: AiSessionStatus.COMPLETED,
        results: {
          create: scored.map(({ product, score }, index) => ({
            productId: product.id,
            rank: index + 1,
            score,
            reason: this.buildRecommendationReason(
              product.cosmeticDetails?.skinTypes ?? [],
              product.cosmeticDetails?.concerns ?? [],
              dto,
            ),
            factors: {
              semanticMatch: semanticOrder.has(product.id),
              ingredientsKnown: Boolean(
                product.cosmeticDetails?.ingredientsLabel ||
                product.productIngredients.length,
              ),
            },
          })),
        },
      },
      select: { id: true },
    });

    return ResponseHelper.success(
      {
        sessionId: session.id,
        results: scored.map(({ product, score }) => ({
          ...product,
          recommendationScore: Number(score.toFixed(4)),
          ingredientDataComplete: Boolean(
            product.cosmeticDetails?.ingredientsLabel ||
            product.productIngredients.length,
          ),
        })),
        safetyNotice:
          'Recommendations are informational, not medical advice. Check the complete label and patch-test when appropriate. Missing ingredient data is not a safety guarantee.',
      },
      'Cosmetic recommendations retrieved',
    );
  }

  private buildRecommendationReason(
    skinTypes: string[],
    concerns: string[],
    dto: CosmeticSearchDto,
  ) {
    const reasons: string[] = [];
    if (
      dto.skinType &&
      skinTypes.some((x) => x.toLowerCase() === dto.skinType!.toLowerCase())
    )
      reasons.push(`listed for ${dto.skinType} skin`);
    const matched =
      dto.concerns?.filter((x) =>
        concerns.some((c) => c.toLowerCase() === x.toLowerCase()),
      ) ?? [];
    if (matched.length)
      reasons.push(`matches listed concern(s): ${matched.join(', ')}`);
    return reasons.length
      ? reasons.join('; ')
      : 'matched by product description and search terms';
  }

  async reindexProduct(productId: string) {
    if (!this.gemini.isConfigured)
      throw new ServiceUnavailableException(
        'Set GEMINI_API_KEY before indexing product embeddings',
      );
    const product = await this.prisma.product.findFirst({
      where: { id: productId, isDeleted: false },
      include: {
        brand: true,
        cosmeticDetails: true,
        productIngredients: { include: { ingredient: true } },
        jewelryDetails: true,
        jewelryMaterials: { include: { material: true } },
        gemstones: { include: { gemstone: true } },
        variants: true,
        media: { where: { mediaType: 'IMAGE' }, take: 5 },
      },
    });
    if (!product) throw new NotFoundException('Product');
    const text = [
      product.name,
      product.shortDescription,
      product.description,
      product.brand?.name,
      product.cosmeticDetails ? JSON.stringify(product.cosmeticDetails) : '',
      product.productIngredients
        .map(
          (x) =>
            `${x.ingredient.name} ${x.ingredient.inciName ?? ''} ${x.ingredientRole ?? ''}`,
        )
        .join('; '),
      product.jewelryDetails ? JSON.stringify(product.jewelryDetails) : '',
      product.jewelryMaterials.map((x) => x.material.name).join('; '),
      product.gemstones.map((x) => x.gemstone.name).join('; '),
      product.variants.map((x) => x.variantName).join('; '),
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 8000);
    const contentHash = createHash('sha256').update(text).digest('hex');
    const model = this.config.get<string>(
      'GEMINI_EMBEDDING_MODEL',
      'gemini-embedding-2',
    );
    const existing = await this.prisma.productEmbedding.findFirst({
      where: { productId, model, contentHash },
      select: { id: true },
    });
    if (existing)
      return ResponseHelper.success(
        { productId, indexed: false, reason: 'unchanged' },
        'Product embedding is already current',
      );
    const values = await this.gemini.embed(text, 'RETRIEVAL_DOCUMENT');
    if (!values)
      throw new ServiceUnavailableException(
        'Embedding provider returned an invalid vector',
      );
    const version =
      (
        await this.prisma.productEmbedding.aggregate({
          where: { productId, model },
          _max: { embeddingVersion: true },
        })
      )._max.embeddingVersion ?? 0;
    const embeddingId = randomUUID();
    const vector = `[${values.join(',')}]`;
    await this.prisma.$transaction(async (tx) => {
      await tx.productEmbedding.create({
        data: {
          id: embeddingId,
          productId,
          model,
          dimensions: 768,
          contentHash,
          embeddingVersion: version + 1,
        },
      });
      await tx.$executeRaw`UPDATE product_embeddings SET embedding = ${vector}::vector WHERE id = ${embeddingId}`;
    });
    return ResponseHelper.success(
      { productId, indexed: true, model, dimensions: values.length },
      'Product embedding indexed',
    );
  }

  async startJewelryTryOn(
    userId: string | null,
    visitorId: string,
    dto: TryOnRequestDto,
    file: Express.Multer.File,
  ) {
    if (!userId && !visitorId) {
      throw new UnauthorizedException('A guest browser session is required for AI try-on.');
    }
    const studioSettings = await this.prisma.aiStudioSetting.upsert({
      where: { id: 1 },
      create: { id: 1 },
      update: {},
    });
    if (!studioSettings.isEnabled)
      throw new ServiceUnavailableException('AI Try-On Studio is temporarily unavailable.');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const generationsToday = await this.prisma.aiTryOnSession.count({
      where: { ...(userId ? { userId } : { visitorId }), createdAt: { gte: today } },
    });
    if (generationsToday >= studioSettings.dailyGenerationLimit)
      throw new BadRequestException('You have reached today’s AI try-on limit. Please try again tomorrow.');
    if (!dto.consent)
      throw new BadRequestException(
        'Explicit image-processing consent is required',
      );
    if (!file) throw new BadRequestException('Upload a JPEG or PNG user photo');
    const safeImage = sanitizeTryOnImage(file.buffer, file.mimetype);
    file.buffer = safeImage.buffer;
    file.mimetype = safeImage.mimeType;
    file.size = safeImage.buffer.length;
    if (
      this.config.get<string>('AI_PRIVATE_PROCESSING_CONFIRMED') !== 'true' ||
      !this.gemini.isConfigured
    ) {
      throw new ServiceUnavailableException(
        'AI image try-on is not enabled. Configure a paid/private AI provider and confirm its data terms first.',
      );
    }
    const maxBytes = Number(
      this.config.get<string>('AI_TRYON_MAX_UPLOAD_BYTES', '10485760'),
    );
    if (file.size > maxBytes)
      throw new BadRequestException(
        `Photo must be ${Math.floor(maxBytes / 1024 / 1024)} MB or smaller`,
      );
    const product = await this.prisma.product.findFirst({
      where: {
        id: dto.productId,
        productCategory: ProductCategoryType.JEWELRY,
        status: ProductStatus.ACTIVE,
        isActive: true,
        isDeleted: false,
      },
      include: {
        jewelryDetails: { select: { category: true } },
          media: {
            where: { mediaType: 'IMAGE' },
            orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
            select: { imageUrl: true, variantId: true, isPrimary: true },
          },
        tryOnAssets: { where: { isActive: true, isApproved: true }, orderBy: { createdAt: 'desc' } },
        variants: { where: { isActive: true } },
      },
    });
    if (!product) throw new NotFoundException('Active jewelry product');
    const selectedVariant = dto.variantId
      ? product.variants.find((variant) => variant.id === dto.variantId)
      : product.variants.find((variant) => variant.isDefault) ?? product.variants[0];
    if (dto.variantId && !selectedVariant)
      throw new BadRequestException('The selected product variation is unavailable');
    const referenceAsset = product.tryOnAssets.find(
      (asset) => asset.variantId === (selectedVariant?.id ?? null),
    ) ?? product.tryOnAssets.find((asset) => asset.variantId === null);
    const productImage = product.media.find(
      (media) => media.variantId && media.variantId === selectedVariant?.id,
    ) ?? product.media.find((media) => media.isPrimary) ?? product.media[0];
    if (!referenceAsset && !productImage)
      throw new BadRequestException(
        'This jewelry product needs a catalog image before AI try-on',
      );
    const jewelryCategory = product.jewelryDetails?.category;
    if (!jewelryCategory) {
      throw new BadRequestException(
        'This jewelry product has no jewelry category. Ask the store to complete its jewelry details before try-on.',
      );
    }
    const supportedJewelryCategories = new Set<JewelryCategory>([
        JewelryCategory.EARRING,
        JewelryCategory.RING,
        JewelryCategory.NECKLACE,
        JewelryCategory.PENDANT,
        JewelryCategory.BRACELET,
        JewelryCategory.ANKLET,
        JewelryCategory.WATCH,
      ]);
    if (!supportedJewelryCategories.has(jewelryCategory)) {
      throw new BadRequestException(
        'AI try-on is not available for this jewelry placement yet',
      );
    }
    if (!studioSettings.supportedCategories.includes(jewelryCategory))
      throw new ServiceUnavailableException('AI try-on is not currently enabled for this jewelry category.');
    const targetVisibility = await this.gemini.inspectJewelryTargetArea({
      photo: file.buffer,
      mimeType: file.mimetype,
      category: jewelryCategory,
    });
    if (targetVisibility !== 'VISIBLE') {
      throw new BadRequestException(
        `The photo does not clearly show the placement area needed for this ${jewelryCategory.toLowerCase()}. Upload a clear photo showing ${this.jewelryTargetArea(jewelryCategory)} and try again. Your photo was not saved.`,
      );
    }

    const savedInput = await this.storage.savePrivate(
      file,
      `${userId ? `users/${userId}` : `guests/${visitorId}`}/try-on`,
    );
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    let sessionId: string;
    try {
      const session = await this.prisma.$transaction(async (tx) => {
        // Serialize per-account quota checks so concurrent requests cannot exceed the daily limit.
        const ownerKey = userId ?? visitorId;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ai-tryon:${ownerKey}`}))`;
        const latestCount = await tx.aiTryOnSession.count({ where: { ...(userId ? { userId } : { visitorId }), createdAt: { gte: today } } });
        if (latestCount >= studioSettings.dailyGenerationLimit)
          throw new BadRequestException('You have reached today’s AI try-on limit. Please try again tomorrow.');
        const consent = await tx.userImageConsent.create({
          data: {
            userId,
            visitorId: userId ? null : visitorId,
            purpose: ImageConsentPurpose.JEWELRY_TRY_ON,
            policyVersion: 'jewelry-tryon-v1',
            expiresAt,
          },
        });
        const image = await tx.userUploadedImage.create({
          data: {
            userId,
            visitorId: userId ? null : visitorId,
            consentId: consent.id,
            imageUrl: savedInput.key,
            mimeType: savedInput.mimeType,
            sizeBytes: BigInt(savedInput.sizeBytes),
            checksum: createHash('sha256').update(file.buffer).digest('hex'),
            status: MediaAssetStatus.UPLOADED,
            expiresAt,
          },
        });
        return tx.aiTryOnSession.create({
          data: {
            userId,
            visitorId: userId ? null : visitorId,
            sourceImageId: image.id,
            mode: AiSessionMode.JEWELRY_TRY_ON,
            status: AiSessionStatus.CREATED,
            provider: 'gemini',
            model: this.config.get<string>(
              'GEMINI_IMAGE_MODEL',
              'gemini-3.1-flash-image',
            ),
            promptVersion: 'jewelry-tryon-v2',
            options: {
              includeFace: true,
              outfitMode: dto.outfitMode ?? TryOnOutfitMode.PRESERVE_OUTFIT,
              consentPolicyVersion: 'jewelry-tryon-v2',
            },
            expiresAt,
            products: {
              create: {
                productId: product.id,
                variantId: selectedVariant?.id,
              },
            },
          },
          select: { id: true },
        });
      });
      sessionId = session.id;
      await this.queue.add(
        TRY_ON_JOB,
        { sessionId, referenceAssetId: referenceAsset?.id },
        {
          attempts: 2,
          backoff: { type: 'exponential', delay: 3000 },
          removeOnComplete: 100,
          removeOnFail: 500,
        },
      );
      try {
        await this.queue.add(
          AI_CLEANUP_JOB,
          { sessionId },
          {
            delay: Math.max(expiresAt.getTime() - Date.now(), 1000),
            removeOnComplete: 1000,
            removeOnFail: 1000,
          },
        );
      } catch {
        // The processing job remains valid; a later successful result schedules image retention cleanup.
        this.logger.warn(
          `Could not schedule initial photo-expiry cleanup for try-on session ${sessionId}`,
        );
      }
    } catch (error) {
      await this.storage.deletePrivate(savedInput.key);
      // Avoid leaving valid-looking consent or an upload record if Redis rejected the job.
      const failedSession = await this.prisma.aiTryOnSession.findFirst({
        where: { sourceImage: { imageUrl: savedInput.key } },
        select: {
          id: true,
          sourceImage: { select: { id: true, consentId: true } },
        },
      });
      if (failedSession?.sourceImage) {
        await this.prisma.$transaction([
          this.prisma.userUploadedImage.updateMany({
            where: { id: failedSession.sourceImage.id },
            data: { status: MediaAssetStatus.DELETED, deletedAt: new Date() },
          }),
          this.prisma.userImageConsent.updateMany({
            where: {
              id: failedSession.sourceImage.consentId,
              status: ImageConsentStatus.GRANTED,
            },
            data: {
              status: ImageConsentStatus.REVOKED,
              revokedAt: new Date(),
              expiresAt: new Date(),
            },
          }),
          this.prisma.aiTryOnSession.updateMany({
            where: { id: failedSession.id, status: AiSessionStatus.CREATED },
            data: {
              status: AiSessionStatus.FAILED,
              completedAt: new Date(),
              errorCode: 'QUEUE_UNAVAILABLE',
              errorMessage:
                'Try-on queue is temporarily unavailable. Please retry.',
            },
          }),
        ]);
      }
      throw error;
    }
    return ResponseHelper.created(
      {
        sessionId,
        status: AiSessionStatus.CREATED,
        statusUrl: `/api/v1/ai/jewelry/try-on/${sessionId}`,
      },
      'Try-on image queued',
    );
  }

  async getTryOn(userId: string | null, visitorId: string, sessionId: string) {
    if (!userId && !visitorId) throw new UnauthorizedException('A guest browser session is required.');
    const session = await this.prisma.aiTryOnSession.findFirst({
      where: { id: sessionId, ...(userId ? { userId } : { visitorId }) },
      include: {
        images: {
          where: { deletedAt: null, status: MediaAssetStatus.READY },
          select: {
            id: true,
            mimeType: true,
            createdAt: true,
            expiresAt: true,
          },
        },
        products: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                media: {
                  where: { isPrimary: true },
                  take: 1,
                  select: { imageUrl: true },
                },
              },
            },
          },
        },
      },
    });
    if (!session) throw new NotFoundException('Try-on session');
    return ResponseHelper.success(
      {
        id: session.id,
        status: session.status,
        errorCode: session.errorCode,
        errorMessage: session.errorMessage,
        options: session.options,
        products: session.products.map((x) => x.product),
        images: session.images.map((image) => ({
          ...image,
          url: `/api/v1/ai/jewelry/try-on/${session.id}/images/${image.id}`,
        })),
        expiresAt: session.expiresAt,
        createdAt: session.createdAt,
      },
      'Try-on session retrieved',
    );
  }

  private jewelryTargetArea(category: JewelryCategory): string {
    const labels: Record<JewelryCategory, string> = {
      RING: 'a hand and finger',
      NECKLACE: 'the neck and upper chest',
      EARRING: 'an ear',
      BRACELET: 'a wrist',
      ANKLET: 'an ankle and foot',
      PENDANT: 'the neck and upper chest',
      BROOCH: 'the upper chest or clothing area where a brooch would be pinned',
      WATCH: 'a wrist',
      OTHER: 'the body area where this jewelry is intended to be worn',
    };
    return labels[category];
  }

  async streamTryOnImage(userId: string | null, visitorId: string, sessionId: string, imageId: string) {
    if (!userId && !visitorId) throw new UnauthorizedException('A guest browser session is required.');
    const image = await this.prisma.aiGeneratedImage.findFirst({
      where: {
        id: imageId,
        sessionId,
        deletedAt: null,
        status: MediaAssetStatus.READY,
        session: userId ? { userId } : { visitorId },
      },
      select: { imageUrl: true, mimeType: true, expiresAt: true },
    });
    if (!image) throw new NotFoundException('Private try-on image');
    if (image.expiresAt && image.expiresAt <= new Date())
      throw new NotFoundException('Private try-on image');
    return {
      bytes: await this.storage.readPrivate(image.imageUrl),
      mimeType: image.mimeType || 'image/jpeg',
    };
  }

  async saveLook(userId: string, dto: SaveLookDto) {
    const image = await this.prisma.aiGeneratedImage.findFirst({
      where: { id: dto.generatedImageId, deletedAt: null, session: { userId } },
      select: { id: true, sessionId: true },
    });
    if (!image)
      throw new ForbiddenException('You can only save your own try-on images');
    const saved = await this.prisma.userSavedLook.create({
      data: {
        userId,
        sessionId: image.sessionId,
        generatedImageId: image.id,
        title: dto.title,
        notes: dto.notes,
      },
      select: {
        id: true,
        title: true,
        notes: true,
        createdAt: true,
        generatedImageId: true,
      },
    });
    await this.prisma.aiGeneratedImage.update({
      where: { id: image.id },
      data: { expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000) },
    });
    return ResponseHelper.created(
      {
        ...saved,
        imageUrl: `/api/v1/ai/jewelry/try-on/${image.sessionId}/images/${image.id}`,
      },
      'Try-on look saved',
    );
  }

  async listSavedLooks(userId: string, query: SavedLooksQueryDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = {
      userId,
      generatedImage: { deletedAt: null, status: MediaAssetStatus.READY },
    };
    const [saved, total] = await Promise.all([
      this.prisma.userSavedLook.findMany({
        where: {
          ...where,
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          generatedImage: {
            select: { id: true, sessionId: true, mimeType: true },
          },
          session: {
            include: {
              products: {
                select: {
                  variantId: true,
                  product: { select: { id: true, name: true, slug: true, productCategory: true, price: true, salePrice: true, stock: true, isActive: true, status: true, media: { where: { isPrimary: true }, take: 1, select: { imageUrl: true } }, variants: { where: { isActive: true }, select: { id: true, variantName: true, sellingPrice: true, stockQuantity: true } } } },
                },
              },
            },
          },
        },
      }),
      this.prisma.userSavedLook.count({ where }),
    ]);
    return ResponseHelper.paginated(
      saved.map((item) => ({
        id: item.id,
        title: item.title,
        notes: item.notes,
        isFavorite: item.isFavorite,
        createdAt: item.createdAt,
        products: item.session?.products.map((x) => ({ ...x.product, variantId: x.variantId })) ?? [],
        imageUrl: item.generatedImage
          ? `/api/v1/ai/jewelry/try-on/${item.generatedImage.sessionId}/images/${item.generatedImage.id}`
          : null,
      })),
      ResponseHelper.buildPaginationMeta(total, page, limit),
      'Saved try-on looks retrieved',
    );
  }

  async deleteSavedLook(userId: string, id: string) {
    const saved = await this.prisma.userSavedLook.findFirst({
      where: { id, userId },
      include: { generatedImage: { select: { id: true, imageUrl: true } } },
    });
    if (!saved) throw new NotFoundException('Saved look');
    const imageToDelete = await this.prisma.$transaction(async (tx) => {
      await tx.userSavedLook.delete({ where: { id } });
      if (saved.generatedImage) {
        const remaining = await tx.userSavedLook.count({
          where: { generatedImageId: saved.generatedImage.id },
        });
        if (!remaining) {
          await tx.aiGeneratedImage.updateMany({
            where: { id: saved.generatedImage.id },
            data: { status: MediaAssetStatus.DELETED, deletedAt: new Date() },
          });
          return saved.generatedImage.imageUrl;
        }
      }
      return null;
    });
    if (imageToDelete) await this.storage.deletePrivate(imageToDelete);
    return ResponseHelper.success(null, 'Saved look removed');
  }

  async setSavedLookFavorite(userId: string, id: string, isFavorite: boolean) {
    const saved = await this.prisma.userSavedLook.findFirst({ where: { id, userId }, select: { id: true } });
    if (!saved) throw new NotFoundException('Saved look');
    const updated = await this.prisma.userSavedLook.update({ where: { id }, data: { isFavorite }, select: { id: true, isFavorite: true } });
    return ResponseHelper.success(updated, 'Saved look favorite status updated');
  }

  async deleteTryOn(userId: string | null, visitorId: string, sessionId: string) {
    if (!userId && !visitorId) throw new UnauthorizedException('A guest browser session is required.');
    const session = await this.prisma.aiTryOnSession.findFirst({
      where: { id: sessionId, ...(userId ? { userId } : { visitorId }) },
      include: { sourceImage: true, images: true },
    });
    if (!session) throw new NotFoundException('Try-on session');
    const savedImageCount = userId ? await this.prisma.userSavedLook.count({
      where: { userId, generatedImageId: { in: session.images.map((image) => image.id) } },
    }) : 0;
    if (savedImageCount) {
      throw new ConflictException(
        'This try-on has saved previews. Delete each saved preview from your saved-look history first.',
      );
    }
    await Promise.all([
      this.storage.deletePrivate(session.sourceImage?.imageUrl),
      ...session.images.map((image) =>
        this.storage.deletePrivate(image.imageUrl),
      ),
    ]);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      if (userId) {
        await tx.userSavedLook.deleteMany({
          where: {
            userId,
            generatedImageId: { in: session.images.map((image) => image.id) },
          },
        });
      }
      await tx.aiGeneratedImage.updateMany({
        where: { sessionId },
        data: { status: MediaAssetStatus.DELETED, deletedAt: now },
      });
      if (session.sourceImage) {
        await tx.userUploadedImage.update({
          where: { id: session.sourceImage.id },
          data: { status: MediaAssetStatus.DELETED, deletedAt: now },
        });
        await tx.userImageConsent.update({
          where: { id: session.sourceImage.consentId },
          data: {
            status: ImageConsentStatus.REVOKED,
            revokedAt: now,
            expiresAt: now,
          },
        });
      }
      await tx.aiTryOnSession.update({
        where: { id: sessionId },
        data: { status: AiSessionStatus.DELETED, completedAt: now },
      });
    });
    return ResponseHelper.success(
      null,
      'Try-on data and generated images permanently deleted',
    );
  }
}
