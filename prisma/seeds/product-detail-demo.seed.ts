import { copyFile, mkdir } from 'fs/promises';
import { join } from 'path';
import {
  BrandVerificationStatus,
  CosmeticTexture,
  Prisma,
  PrismaClient,
  ProductAuthenticityType,
  ProductCategoryType,
  ProductCondition,
  ProductDisplayType,
  ProductImageRole,
  ProductMediaType,
  ProductStatus,
  ProductType,
} from '../generated/client';

const DEMO_BRAND = 'Shop Now Demo Beauty';
const DEMO_CATEGORY = 'Demo Beauty Products';
const DEMO_SUBCATEGORY = 'Demo Skincare';

const products = [
  {
    sku: 'SN-DEMO-GLOWSHIELD-70',
    slug: 'demo-only-glowshield-sunscreen',
    name: 'DEMO ONLY — GlowShield Daily Sunscreen SPF 50+',
    alt: 'Synthetic demo sunscreen bottle on a soft pink studio background',
    file: 'demo-glowshield-sunscreen.png',
    price: 1190,
    salePrice: 1047,
    volume: 70,
    texture: CosmeticTexture.CREAM,
    description:
      'Demonstration listing only. This generated image and fictional product are not a real Shop Now product and are not for sale. Product facts and SPF claim are fictional and must not be relied on.',
    shortDescription: 'Demo-only sunscreen product detail page preview.',
    usage: null,
    faq: undefined,
  },
  {
    sku: 'SN-DEMO-CBRIGHT-30',
    slug: 'demo-only-c-bright-serum',
    name: 'DEMO ONLY — C Bright Serum',
    alt: 'Synthetic demo serum bottle on a clean beauty studio background',
    file: 'demo-c-bright-serum.png',
    price: 1490,
    salePrice: 1326,
    volume: 30,
    texture: CosmeticTexture.SERUM,
    description:
      'Demonstration listing only. This generated image and fictional product are not a real Shop Now product and are not for sale. No ingredient, concentration, or efficacy claims are verified.',
    shortDescription: 'Demo-only serum product detail page preview.',
    usage: null,
    faq: undefined,
  },
  {
    sku: 'SN-DEMO-BARRIER-50',
    slug: 'demo-only-daily-barrier-cream',
    name: 'DEMO ONLY — Daily Barrier Cream',
    alt: 'Synthetic demo moisturizer jar on a clean beauty studio background',
    file: 'demo-daily-barrier-cream.png',
    price: 1290,
    salePrice: null,
    volume: 50,
    texture: CosmeticTexture.CREAM,
    description:
      'Demonstration listing only. This generated image and fictional product are not a real Shop Now product and are not for sale. No ingredient or skin compatibility claims are verified.',
    shortDescription: 'Demo-only moisturizer product detail page preview.',
    usage: null,
    faq: [
      {
        question: 'Is Daily Barrier Cream a real product available to buy?',
        answer: 'No. This is a fictional demo listing for previewing the product page and is not for sale.',
      },
      {
        question: 'Are its ingredients or skin compatibility verified?',
        answer: 'No. This demo listing does not have verified ingredient or skin compatibility information.',
      },
      {
        question: 'Can I use this page as real product advice?',
        answer: 'No. It is only a storefront preview. For real product guidance, check the packaging or ask the manufacturer of the product you purchase.',
      },
    ],
  },
] as const;

/** Adds safe, clearly fictional products and local images for the storefront detail-page preview. */
export async function seedProductDetailDemo(prisma: PrismaClient) {
  const assetsDir = join(process.cwd(), 'prisma', 'seeds', 'assets', 'product-detail-demo');
  const uploadsDir = join(process.cwd(), 'uploads', 'products', 'demo-catalog');
  await mkdir(uploadsDir, { recursive: true });

  const brand = await prisma.brand.upsert({
    where: { name: DEMO_BRAND },
    update: { isActive: true, description: 'Fictional brand used only for local UI demonstration.' },
    create: {
      name: DEMO_BRAND,
      slug: 'shop-now-demo-beauty',
      isActive: true,
      verificationStatus: BrandVerificationStatus.UNVERIFIED,
      description: 'Fictional brand used only for local UI demonstration.',
    },
    select: { id: true },
  });

  let category = await prisma.category.findUnique({ where: { name: DEMO_CATEGORY }, select: { id: true } });
  if (!category) {
    const aggregate = await prisma.category.aggregate({ _max: { sortOrder: true } });
    category = await prisma.category.create({
      data: { name: DEMO_CATEGORY, slug: 'demo-beauty-products', isActive: true, sortOrder: (aggregate._max.sortOrder ?? 0) + 1 },
      select: { id: true },
    });
  }

  let subCategory = await prisma.subCategory.findUnique({ where: { name: DEMO_SUBCATEGORY }, select: { id: true, categoryId: true } });
  if (!subCategory) {
    const aggregate = await prisma.subCategory.aggregate({ where: { categoryId: category.id }, _max: { sortOrder: true } });
    subCategory = await prisma.subCategory.create({
      data: { name: DEMO_SUBCATEGORY, slug: 'demo-skincare', categoryId: category.id, isActive: true, sortOrder: (aggregate._max.sortOrder ?? 0) + 1 },
      select: { id: true, categoryId: true },
    });
  } else if (subCategory.categoryId !== category.id) {
    throw new Error(`The demo subcategory "${DEMO_SUBCATEGORY}" already belongs to another category; refusing to modify it.`);
  }

  const results: Array<{ id: string; name: string }> = [];
  for (const [index, item] of products.entries()) {
    const source = join(assetsDir, item.file);
    const destination = join(uploadsDir, item.file);
    await copyFile(source, destination);
    const publicPath = `/uploads/products/demo-catalog/${item.file}`;

    const product = await prisma.product.upsert({
      where: { sku: item.sku },
      update: {
        name: item.name,
        slug: item.slug,
        shortDescription: item.shortDescription,
        description: item.description,
        productType: ProductType.SIMPLE,
        productCategory: ProductCategoryType.COSMETICS,
        condition: ProductCondition.NEW,
        authenticityType: ProductAuthenticityType.UNBRANDED,
        authenticityVerified: false,
        status: ProductStatus.ACTIVE,
        displayType: index === 0 ? ProductDisplayType.FEATURED : ProductDisplayType.NORMAL,
        price: item.price,
        salePrice: item.salePrice,
        stock: 0,
        isActive: true,
        isDeleted: false,
        deletedAt: null,
        publishedAt: new Date(),
        sellerName: 'Shop Now Demo Catalog',
        manufacturer: 'Fictional demo listing',
        countryOfOrigin: null,
        categoryId: category.id,
        subCategoryId: subCategory.id,
        brandId: brand.id,
        ...(item.faq?.length ? { faq: item.faq as unknown as Prisma.InputJsonValue } : {}),
      },
      create: {
        sku: item.sku,
        name: item.name,
        slug: item.slug,
        shortDescription: item.shortDescription,
        description: item.description,
        productType: ProductType.SIMPLE,
        productCategory: ProductCategoryType.COSMETICS,
        condition: ProductCondition.NEW,
        authenticityType: ProductAuthenticityType.UNBRANDED,
        authenticityVerified: false,
        status: ProductStatus.ACTIVE,
        displayType: index === 0 ? ProductDisplayType.FEATURED : ProductDisplayType.NORMAL,
        price: item.price,
        salePrice: item.salePrice,
        stock: 0,
        isActive: true,
        isDeleted: false,
        publishedAt: new Date(),
        sellerName: 'Shop Now Demo Catalog',
        manufacturer: 'Fictional demo listing',
        categoryId: category.id,
        subCategoryId: subCategory.id,
        brandId: brand.id,
        ...(item.faq?.length ? { faq: item.faq as unknown as Prisma.InputJsonValue } : {}),
      },
      select: { id: true, name: true },
    });
    results.push(product);

    await prisma.productMedia.upsert({
      where: { productId_sortOrder: { productId: product.id, sortOrder: 0 } },
      update: {
        variantId: null,
        mediaType: ProductMediaType.IMAGE,
        imageUrl: publicPath,
        thumbnailUrl: publicPath,
        imageRole: ProductImageRole.FRONT,
        isPrimary: true,
        altText: `DEMO ONLY — ${item.alt}`,
      },
      create: {
        productId: product.id,
        mediaType: ProductMediaType.IMAGE,
        imageUrl: publicPath,
        thumbnailUrl: publicPath,
        imageRole: ProductImageRole.FRONT,
        isPrimary: true,
        sortOrder: 0,
        altText: `DEMO ONLY — ${item.alt}`,
      },
    });

    await prisma.productMetadata.upsert({
      where: { productId: product.id },
      update: { metaTitle: item.name, metaDescription: item.shortDescription, metaKeywords: ['demo', 'fictional', 'skincare'] },
      create: { productId: product.id, metaTitle: item.name, metaDescription: item.shortDescription, metaKeywords: ['demo', 'fictional', 'skincare'] },
    });

    await prisma.cosmeticDetail.upsert({
      where: { productId: product.id },
      update: {
        texture: item.texture,
        skinTypes: [],
        concerns: [],
        benefits: ['Demo listing — no verified product benefits.'],
        usageInstructions: item.usage,
        warnings: 'Fictional demo product. Do not use as a real cosmetic or rely on generated packaging claims.',
        ingredientsLabel: null,
        fragranceFree: null,
        alcoholFree: null,
        vegan: null,
        crueltyFree: null,
        volume: item.volume,
        volumeUnit: 'ml',
        shelfLifeMonths: null,
        dataVerifiedAt: null,
      },
      create: {
        productId: product.id,
        texture: item.texture,
        skinTypes: [],
        concerns: [],
        benefits: ['Demo listing — no verified product benefits.'],
        usageInstructions: item.usage,
        warnings: 'Fictional demo product. Do not use as a real cosmetic or rely on generated packaging claims.',
        volume: item.volume,
        volumeUnit: 'ml',
      },
    });
  }

  console.log(`Product-detail demo catalog ready (${results.length} fictional, out-of-stock products):`);
  for (const product of results) console.log(`- ${product.name} (${product.id})`);
  return results;
}
