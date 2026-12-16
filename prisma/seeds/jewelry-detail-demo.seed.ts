import { chmod, copyFile, mkdir } from 'fs/promises';
import { join, resolve } from 'path';
import {
  JewelryCategory,
  PrismaClient,
  ProductCategoryType,
  ProductImageRole,
  ProductMediaType,
} from '../generated/client';

const PRODUCT_SLUG = 'geometric-bar-stud-earrings';
const IMAGE_FILE = 'demo-geometric-bar-stud-earrings.png';
const IMAGE_ALT =
  'Illustrative demo image of geometric gold-tone bar stud earrings; verify against the actual item before sale.';
const TRY_ON_ASSET_NAME = 'DEMO ONLY - approved Geometric Bar Stud Earrings reference';
const TRY_ON_ASSET_KEY = (productId: string) =>
  `catalog/jewelry/${productId}/demo-geometric-bar-stud-earrings.png`;

/** Attach a local demonstration image to the existing jewelry demo product only. */
export async function seedJewelryDetailDemo(prisma: PrismaClient) {
  const product = await prisma.product.findUnique({
    where: { slug: PRODUCT_SLUG },
    select: { id: true, name: true, productCategory: true },
  });

  if (!product) {
    throw new Error(
      `Cannot attach the jewelry demo image: product "${PRODUCT_SLUG}" was not found. Run the jewelry demo seed first.`,
    );
  }
  if (product.productCategory !== ProductCategoryType.JEWELRY) {
    throw new Error(`Refusing to attach jewelry try-on data to non-jewelry product "${PRODUCT_SLUG}".`);
  }

  await prisma.jewelryDetail.upsert({
    where: { productId: product.id },
    update: { category: JewelryCategory.EARRING },
    create: { productId: product.id, category: JewelryCategory.EARRING },
  });

  const assetsDir = join(
    process.cwd(),
    'prisma',
    'seeds',
    'assets',
    'product-detail-demo',
  );
  const uploadsDir = join(
    process.cwd(),
    'uploads',
    'products',
    'demo-catalog',
  );
  await mkdir(uploadsDir, { recursive: true });
  await copyFile(join(assetsDir, IMAGE_FILE), join(uploadsDir, IMAGE_FILE));

  const imageUrl = `/uploads/products/demo-catalog/${IMAGE_FILE}`;
  const media = await prisma.productMedia.upsert({
    where: {
      productId_sortOrder: { productId: product.id, sortOrder: 0 },
    },
    update: {
      variantId: null,
      mediaType: ProductMediaType.IMAGE,
      imageUrl,
      thumbnailUrl: imageUrl,
      imageRole: ProductImageRole.FRONT,
      isPrimary: true,
      altText: IMAGE_ALT,
    },
    create: {
      productId: product.id,
      mediaType: ProductMediaType.IMAGE,
      imageUrl,
      thumbnailUrl: imageUrl,
      imageRole: ProductImageRole.FRONT,
      isPrimary: true,
      sortOrder: 0,
      altText: IMAGE_ALT,
    },
    select: { id: true, imageUrl: true },
  });

  // The demo storefront entry uses this same catalog photo as its private try-on reference.
  // It is explicitly labeled as demo data and is never exposed through the public product API.
  const privateRoot = resolve(
    process.env.PRIVATE_UPLOAD_DIR || join(process.cwd(), 'private-uploads'),
  );
  const privateKey = TRY_ON_ASSET_KEY(product.id);
  const privatePath = join(privateRoot, 'catalog', 'jewelry', product.id, 'demo-geometric-bar-stud-earrings.png');
  await mkdir(join(privateRoot, 'catalog', 'jewelry', product.id), { recursive: true });
  await copyFile(join(assetsDir, IMAGE_FILE), privatePath);
  await chmod(privatePath, 0o600);
  const existingTryOnAsset = await prisma.jewelryTryOnAsset.findFirst({
    where: { productId: product.id, assetName: TRY_ON_ASSET_NAME },
    select: { id: true },
  });
  const tryOnAssetData = {
    assetUrl: privateKey,
    assetType: 'IMAGE',
    processor: 'seed-demo',
    isActive: true,
    isApproved: true,
  };
  if (existingTryOnAsset) {
    await prisma.jewelryTryOnAsset.update({
      where: { id: existingTryOnAsset.id },
      data: tryOnAssetData,
    });
  } else {
    await prisma.jewelryTryOnAsset.create({
      data: {
        productId: product.id,
        assetName: TRY_ON_ASSET_NAME,
        ...tryOnAssetData,
      },
    });
  }

  console.log(`Jewelry detail demo image attached to ${product.name}: ${media.imageUrl}`);
  console.log(`Approved private demo try-on reference created for ${product.name}.`);
  return media;
}
