import { chmod, copyFile, mkdir } from 'fs/promises';
import { join, resolve } from 'path';
import {
  JewelryCategory,
  PrismaClient,
  ProductAuthenticityType,
  ProductCategoryType,
  ProductCondition,
  ProductDisplayType,
  ProductStatus,
  ProductType,
} from '../generated/client';

const DEMO_SKU = 'DEMO-TRYON-GOLD-RING-001';
const DEMO_SLUG = 'demo-ai-try-on-gold-solitaire-ring';
const DEMO_ASSET_NAME = 'DEMO ONLY - synthetic gold ring reference';
const DEMO_ASSET_KEY = (productId: string) =>
  `catalog/jewelry/${productId}/demo-gold-solitaire-ring.png`;

/** Idempotently creates a clearly labeled, synthetic product for local try-on testing. */
export async function seedJewelryTryOnDemo(prisma: PrismaClient) {
  const product = await prisma.product.upsert({
    where: { sku: DEMO_SKU },
    update: {
      name: 'DEMO ONLY - Gold Solitaire Ring',
      slug: DEMO_SLUG,
      shortDescription:
        'Synthetic catalog item for testing the private jewelry try-on flow.',
      description:
        'This is demo data. The image is AI-generated and does not represent a real product for sale.',
      productType: ProductType.SIMPLE,
      productCategory: ProductCategoryType.JEWELRY,
      condition: ProductCondition.NEW,
      authenticityType: ProductAuthenticityType.UNBRANDED,
      status: ProductStatus.ACTIVE,
      displayType: ProductDisplayType.NORMAL,
      price: 1000,
      stock: 1,
      isActive: true,
      isDeleted: false,
      sellerName: 'Shop Now Demo Catalog',
    },
    create: {
      name: 'DEMO ONLY - Gold Solitaire Ring',
      slug: DEMO_SLUG,
      shortDescription:
        'Synthetic catalog item for testing the private jewelry try-on flow.',
      description:
        'This is demo data. The image is AI-generated and does not represent a real product for sale.',
      productType: ProductType.SIMPLE,
      productCategory: ProductCategoryType.JEWELRY,
      condition: ProductCondition.NEW,
      authenticityType: ProductAuthenticityType.UNBRANDED,
      status: ProductStatus.ACTIVE,
      displayType: ProductDisplayType.NORMAL,
      price: 1000,
      stock: 1,
      sku: DEMO_SKU,
      isActive: true,
      sellerName: 'Shop Now Demo Catalog',
    },
    select: { id: true, name: true },
  });

  await prisma.jewelryDetail.upsert({
    where: { productId: product.id },
    update: {
      category: JewelryCategory.RING,
      metalType: 'Yellow gold (synthetic demo)',
      metalPurity: 'Demo only',
      style: 'Solitaire',
      authenticityNotes:
        'Synthetic AI-generated test asset; not a real product.',
    },
    create: {
      productId: product.id,
      category: JewelryCategory.RING,
      metalType: 'Yellow gold (synthetic demo)',
      metalPurity: 'Demo only',
      style: 'Solitaire',
      authenticityNotes:
        'Synthetic AI-generated test asset; not a real product.',
    },
  });

  const assetPath = join(
    process.cwd(),
    'prisma',
    'seeds',
    'assets',
    'demo-gold-solitaire-ring.png',
  );
  const privateRoot = resolve(
    process.env.PRIVATE_UPLOAD_DIR || join(process.cwd(), 'private-uploads'),
  );
  const privateKey = DEMO_ASSET_KEY(product.id);
  const destination = join(privateRoot, privateKey);
  await mkdir(join(privateRoot, 'catalog', 'jewelry', product.id), {
    recursive: true,
  });
  await copyFile(assetPath, destination);
  await chmod(destination, 0o600);

  const existingAsset = await prisma.jewelryTryOnAsset.findFirst({
    where: { productId: product.id, assetName: DEMO_ASSET_NAME },
    select: { id: true },
  });
  const assetData = {
    assetUrl: privateKey,
    assetType: 'IMAGE',
    processor: 'seed-demo',
    isActive: true,
    isApproved: true,
  };
  const asset = existingAsset
    ? await prisma.jewelryTryOnAsset.update({
        where: { id: existingAsset.id },
        data: assetData,
        select: { id: true },
      })
    : await prisma.jewelryTryOnAsset.create({
        data: {
          productId: product.id,
          assetName: DEMO_ASSET_NAME,
          ...assetData,
        },
        select: { id: true },
      });

  console.log(
    `Jewelry try-on demo seeded: ${product.name} (product ${product.id}, approved asset ${asset.id})`,
  );
  return { productId: product.id, assetId: asset.id };
}
