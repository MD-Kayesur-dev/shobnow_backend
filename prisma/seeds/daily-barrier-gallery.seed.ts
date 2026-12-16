import { copyFile, mkdir } from 'fs/promises';
import { join } from 'path';
import {
  PrismaClient,
  ProductImageRole,
  ProductMediaType,
} from '../generated/client';

const PRODUCT_SKU = 'SN-DEMO-BARRIER-50';
const PRODUCT_SLUG = 'demo-only-daily-barrier-cream';
const GALLERY_IMAGES = [
  {
    file: 'demo-daily-barrier-cream-texture.png',
    altText: 'DEMO ONLY — Daily Barrier Cream texture and cream swatch',
  },
  {
    file: 'demo-daily-barrier-cream-closeup.png',
    altText: 'DEMO ONLY — Daily Barrier Cream jar close-up',
  },
  {
    file: 'demo-daily-barrier-cream-flatlay.png',
    altText: 'DEMO ONLY — Daily Barrier Cream product flat lay',
  },
] as const;

/** Add or refresh only the gallery images for the Daily Barrier Cream demo product. */
export async function seedDailyBarrierGallery(prisma: PrismaClient) {
  const product = await prisma.product.findFirst({
    where: { sku: PRODUCT_SKU, slug: PRODUCT_SLUG, isDeleted: false },
    select: { id: true, name: true },
  });

  if (!product) {
    throw new Error(
      `Product ${PRODUCT_SKU} was not found. Create the Daily Barrier Cream demo product first.`,
    );
  }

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

  for (const [index, image] of GALLERY_IMAGES.entries()) {
    await copyFile(join(assetsDir, image.file), join(uploadsDir, image.file));
    const imageUrl = `/uploads/products/demo-catalog/${image.file}`;
    const sortOrder = index + 1; // Preserve the existing primary image at position 0.

    await prisma.productMedia.upsert({
      where: {
        productId_sortOrder: { productId: product.id, sortOrder },
      },
      update: {
        variantId: null,
        mediaType: ProductMediaType.IMAGE,
        imageUrl,
        thumbnailUrl: imageUrl,
        imageRole: ProductImageRole.DETAIL,
        isPrimary: false,
        altText: image.altText,
      },
      create: {
        productId: product.id,
        mediaType: ProductMediaType.IMAGE,
        imageUrl,
        thumbnailUrl: imageUrl,
        imageRole: ProductImageRole.DETAIL,
        isPrimary: false,
        sortOrder,
        altText: image.altText,
      },
    });
  }

  const imageCount = await prisma.productMedia.count({
    where: { productId: product.id, mediaType: ProductMediaType.IMAGE },
  });
  console.log(
    `Added/refreshed ${GALLERY_IMAGES.length} gallery images for ${product.name}. Total product images: ${imageCount}.`,
  );
  return { productId: product.id, imageCount };
}
