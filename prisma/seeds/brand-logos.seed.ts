import { copyFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { PrismaClient } from '../generated/client';

export const BRAND_LOGO_SEEDS = [
  { slug: 'aura-skincare', file: 'aura-skincare.svg' },
  { slug: 'lumina-derma', file: 'lumina-derma.svg' },
  { slug: 'velvet-botanics', file: 'velvet-botanics.svg' },
  { slug: 'glow-science', file: 'glow-science.svg' },
  { slug: 'pure-balance', file: 'pure-balance.svg' },
  { slug: 'shobnow-fine-jewelry', file: 'shobnow-fine-jewelry.svg' },
  { slug: 'artisan-goldworks', file: 'artisan-goldworks.svg' },
  { slug: 'elegance-gemstones', file: 'elegance-gemstones.svg' },
  { slug: 'nova-atelier', file: 'nova-atelier.svg' },
  { slug: 'luxe-solitaire', file: 'luxe-solitaire.svg' },
] as const;

/**
 * Copies seeded brand logo assets to /uploads/brands and updates Brand.logo paths in DB.
 */
export async function seedBrandLogos(prisma: PrismaClient) {
  const assetsDir = join(process.cwd(), 'prisma', 'seeds', 'assets', 'brands');
  const uploadsDir = join(process.cwd(), 'uploads', 'brands');
  await mkdir(uploadsDir, { recursive: true });

  let updatedCount = 0;

  for (const item of BRAND_LOGO_SEEDS) {
    await copyFile(join(assetsDir, item.file), join(uploadsDir, item.file));
    const result = await prisma.brand.updateMany({
      where: { slug: item.slug },
      data: { logo: `/uploads/brands/${item.file}` },
    });
    updatedCount += result.count;
  }

  console.log(
    `[Brand Logos] Copied ${BRAND_LOGO_SEEDS.length} logo assets and updated ${updatedCount} brand records.`,
  );
}
