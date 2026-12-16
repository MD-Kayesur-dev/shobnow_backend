import { copyFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { BannerStatus, BannerType, PrismaClient } from '../generated/client';

const footerBanners = [
  {
    id: 'homepage-footer-skincare-promo-2026',
    title: 'Skincare Essentials',
    file: 'skincare-essentials.png',
    position: 1,
  },
  {
    id: 'homepage-footer-beauty-favorites-2026',
    title: 'Beauty Favorites',
    file: 'beauty-favorites.png',
    position: 2,
  },
] as const;

/** Seeds demo footer banners into unused active slots without changing admin content. */
export async function seedFooterBanners(prisma: PrismaClient) {
  const existing = await prisma.banner.findMany({
    where: {
      type: BannerType.FOOTER,
      status: BannerStatus.ACTIVE,
    },
    select: { position: true },
  });
  const occupiedPositions = new Set(existing.map(({ position }) => position));
  const availableBanners = footerBanners.filter(
    ({ position }) => !occupiedPositions.has(position),
  );

  if (availableBanners.length === 0) {
    console.log('Both active footer banner slots are already occupied; leaving them unchanged.');
    return;
  }

  const assetsDir = join(process.cwd(), 'prisma', 'seeds', 'assets', 'homepage-banners');
  const uploadsDir = join(process.cwd(), 'uploads', 'banners');
  await mkdir(uploadsDir, { recursive: true });

  for (const banner of availableBanners) {
    const alreadySeeded = await prisma.banner.findUnique({
      where: { id: banner.id },
      select: { id: true },
    });
    if (alreadySeeded) {
      console.log(`Footer banner ${banner.id} already exists; leaving it unchanged.`);
      continue;
    }

    await copyFile(
      join(assetsDir, banner.file),
      join(uploadsDir, banner.file),
    );
    await prisma.banner.create({
      data: {
        id: banner.id,
        title: banner.title,
        subtitle: null,
        image: `/uploads/banners/${banner.file}`,
        targetUrl: '/shop',
        type: BannerType.FOOTER,
        position: banner.position,
        sortOrder: banner.position,
        status: BannerStatus.ACTIVE,
        startsAt: null,
        endsAt: null,
      },
    });
    console.log(`Seeded footer banner: ${banner.title} (position ${banner.position}).`);
  }
}
