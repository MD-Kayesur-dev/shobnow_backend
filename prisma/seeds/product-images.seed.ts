import 'dotenv/config';
import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  PrismaClient,
  ProductImageRole,
  ProductMediaType,
} from '../generated/client';
import { PrismaPg } from '@prisma/adapter-pg';

const PRODUCT_IMAGES = [
  { sku: 'TO-PLANT-SQUALANE', file: 'plant-squalane.jpg', alt: 'Skincare facial oil dropper bottle' },
  { sku: 'TO-AZA-10', file: 'azelaic-suspension.jpg', alt: 'Skincare suspension tube' },
  { sku: 'TO-CAFFEINE-EGCG', file: 'caffeine-eye-serum.jpg', alt: 'Amber eye serum dropper bottle' },
  { sku: 'TO-GLY-7-TONER', file: 'glycolic-toner.jpg', alt: 'Exfoliating toner bottle' },
  { sku: 'TO-HA-B5-ORIG', file: 'hyaluronic-serum.jpg', alt: 'Hyaluronic serum dropper bottle' },
  { sku: 'TO-NMF-HA', file: 'moisturizing-factors-cream.jpg', alt: 'Moisturizer jar' },
  { sku: 'TO-NIA-ZINC', file: 'niacinamide-serum.jpg', alt: 'Niacinamide serum bottle' },
  { sku: 'TO-SAL-2', file: 'salicylic-solution.jpg', alt: 'Salicylic acid serum bottle' },
  { sku: 'TO-SOOTH-BARRIER', file: 'soothing-barrier-serum.jpg', alt: 'Barrier support serum bottle' },
  { sku: 'TO-SQUALANE-CLEANSER', file: 'squalane-cleanser.jpg', alt: 'Squalane cleanser tube' },
  { sku: 'SNS-ANKLET-CHAIN-01', file: 'chain-anklet.jpg', alt: 'Gold chain anklet' },
  { sku: 'SNS-EAR-DROP-CZ-01', file: 'cz-drop-earrings.jpg', alt: 'Cubic zirconia drop earrings' },
  { sku: 'SNS-BRACELET-TENNIS-01', file: 'tennis-bracelet.jpg', alt: 'Cubic zirconia tennis bracelet' },
  { sku: 'SNS-EAR-BAR-01', file: 'bar-stud-earrings.jpg', alt: 'Geometric gold bar stud earrings' },
  { sku: 'SNS-EAR-HOOP-01', file: 'polished-hoop-earrings.jpg', alt: 'Polished gold hoop earrings' },
  { sku: 'SNS-EAR-PEARL-01', file: 'pearl-stud-earrings.jpg', alt: 'Pearl stud earrings' },
  { sku: 'SNS-NECK-CABLE-01', file: 'cable-chain-necklace.jpg', alt: 'Gold cable chain necklace' },
  { sku: 'SNS-NECK-PENDANT-01', file: 'round-pendant-necklace.jpg', alt: 'Round pendant chain necklace' },
  { sku: 'SNS-RING-CZ-01', file: 'cz-solitaire-ring.jpg', alt: 'Gold cubic zirconia solitaire ring' },
  { sku: 'SNS-BANGLE-SLIM-01', file: 'slim-bangle.jpg', alt: 'Slim polished gold bangle' },
] as const;

async function seedProductImages() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is not configured.');
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run the local product image seed in production.');
  }
  const databaseUrl = new URL(connectionString);
  if (
    !['localhost', '127.0.0.1', '::1'].includes(databaseUrl.hostname) ||
    databaseUrl.pathname !== '/mydb'
  ) {
    throw new Error('Refusing to seed product images outside the local mydb database.');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  const sourceDir = join(process.cwd(), 'prisma', 'seed-assets', 'product-images');
  const uploadDir = join(process.cwd(), 'uploads', 'products', 'catalog');
  try {
    const products = await prisma.product.findMany({
      where: {
        isDeleted: false,
        sku: { in: PRODUCT_IMAGES.map((item) => item.sku) },
      },
      select: { id: true, sku: true, name: true },
    });
    const productsBySku = new Map(products.map((product) => [product.sku, product]));
    const missingSkus = PRODUCT_IMAGES.filter((item) => !productsBySku.has(item.sku));
    if (missingSkus.length) {
      throw new Error(`Products missing from local catalog: ${missingSkus.map((item) => item.sku).join(', ')}`);
    }

    await mkdir(uploadDir, { recursive: true });
    for (const item of PRODUCT_IMAGES) {
      await copyFile(join(sourceDir, item.file), join(uploadDir, item.file));
    }

    for (const item of PRODUCT_IMAGES) {
      const product = productsBySku.get(item.sku)!;
      const imageUrl = `/uploads/products/catalog/${item.file}`;
      await prisma.productMedia.upsert({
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
          altText: item.alt,
        },
        create: {
          productId: product.id,
          mediaType: ProductMediaType.IMAGE,
          imageUrl,
          thumbnailUrl: imageUrl,
          imageRole: ProductImageRole.FRONT,
          isPrimary: true,
          sortOrder: 0,
          altText: item.alt,
        },
      });
    }

    console.log(`Product images seeded for ${PRODUCT_IMAGES.length} products.`);
  } finally {
    await prisma.$disconnect();
  }
}

void seedProductImages().catch((error: unknown) => {
  console.error(
    'Product image seed failed:',
    error instanceof Error ? error.message : 'unknown error',
  );
  process.exitCode = 1;
});
