import { copyFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { BannerStatus, BannerType, PrismaClient } from '../generated/client';

const banners = [
  {
    id: 'homepage-beauty-festival-hero-2026',
    title: 'BEAUTY FESTIVAL\nGLOW YOUR WAY',
    subtitle: 'Discover skincare and makeup favorites for your everyday routine.',
    file: 'beauty-festival-hero.png',
    type: BannerType.PRIMARY,
    position: 1,
  },
  {
    id: 'homepage-skincare-essentials-2026',
    title: 'Skincare Essentials',
    subtitle: 'Find your everyday glow',
    file: 'skincare-essentials.png',
    type: BannerType.SECONDARY,
    position: 2,
  },
  {
    id: 'homepage-jewelry-edit-2026',
    title: 'THE JEWELRY EDIT',
    subtitle: 'A little shine for every day',
    file: 'jewelry-edit.png',
    type: BannerType.SECONDARY,
    position: 3,
  },
  {
    id: 'homepage-beauty-favorites-2026',
    title: 'Beauty Favorites',
    subtitle: 'Discover something lovely',
    file: 'beauty-favorites.png',
    type: BannerType.SECONDARY,
    position: 4,
  },
] as const;

async function seedBlackFridayCard(prisma: PrismaClient) {
  const image = '/uploads/banners/black-friday-beauty.png';
  const legacyLogoImage = '/uploads/banners/8cecfbc7-d6e8-4446-839e-0aa9c71803e8.png';
  const assetsDir = join(process.cwd(), 'prisma', 'seeds', 'assets', 'homepage-banners');
  const uploadsDir = join(process.cwd(), 'uploads', 'banners');
  const assetPath = join(assetsDir, 'black-friday-beauty.png');
  const uploadPath = join(uploadsDir, 'black-friday-beauty.png');

  const existing = await prisma.banner.findFirst({
    where: {
      type: BannerType.SECONDARY,
      position: 1,
      status: BannerStatus.ACTIVE,
    },
  });

  if (existing) {
    if (existing.title !== 'Black Friday Sale' || existing.image !== legacyLogoImage) return;
    await mkdir(uploadsDir, { recursive: true });
    await copyFile(assetPath, uploadPath);
    await prisma.banner.update({ where: { id: existing.id }, data: { image } });
    console.log('Replaced the logo artwork in the dynamic Black Friday banner API record.');
    return;
  }

  await mkdir(uploadsDir, { recursive: true });
  await copyFile(assetPath, uploadPath);
  await prisma.banner.create({
    data: {
      id: 'homepage-black-friday-beauty-2026',
      title: 'Black Friday Sale',
      subtitle: 'Up to 40% off selected products',
      image,
      targetUrl: '/collections/black-friday',
      type: BannerType.SECONDARY,
      position: 1,
      sortOrder: 1,
      status: BannerStatus.ACTIVE,
    },
  });
  console.log('Seeded the dynamic Black Friday secondary banner.');
}

/** Seeds only the empty hero and secondary homepage placements. */
export async function seedHomepageBanners(prisma: PrismaClient) {
  await seedBlackFridayCard(prisma);

  const seedIds = banners.map(({ id }) => id);
  const existingSeeds = await prisma.banner.count({ where: { id: { in: seedIds } } });
  if (existingSeeds === banners.length) {
    console.log('Homepage hero banners already seeded; leaving them unchanged.');
    return;
  }
  if (existingSeeds > 0) {
    throw new Error('Homepage banner seed is incomplete; refusing to change existing banner data.');
  }

  const activePlacements = await prisma.banner.findMany({
    where: {
      status: BannerStatus.ACTIVE,
      OR: [
        { type: BannerType.PRIMARY },
        ...banners
          .filter(({ type }) => type === BannerType.SECONDARY)
          .map(({ type, position }) => ({ type, position })),
      ],
    },
    select: { type: true, position: true },
  });
  const occupiedPrimaryPositions = new Set(
    activePlacements
      .filter(({ type }) => type === BannerType.PRIMARY)
      .map(({ position }) => position),
  );
  const primaryPosition = [1, 2, 3, 4].find(
    (position) => !occupiedPrimaryPositions.has(position),
  );
  const occupiedSecondaryPositions = new Set(
    activePlacements
      .filter(({ type }) => type === BannerType.SECONDARY)
      .map(({ position }) => position),
  );
  const conflictingSecondaryPositions = [2, 3, 4].filter((position) =>
    occupiedSecondaryPositions.has(position),
  );
  if (!primaryPosition || conflictingSecondaryPositions.length) {
    throw new Error(
      `Homepage banner positions already contain admin content (${[
        ...(!primaryPosition ? ['all PRIMARY positions'] : []),
        ...conflictingSecondaryPositions.map((position) => `SECONDARY ${position}`),
      ].join(', ')}); leaving it unchanged.`,
    );
  }

  const assetsDir = join(process.cwd(), 'prisma', 'seeds', 'assets', 'homepage-banners');
  const uploadsDir = join(process.cwd(), 'uploads', 'banners');
  await mkdir(uploadsDir, { recursive: true });
  for (const banner of banners) {
    await copyFile(join(assetsDir, banner.file), join(uploadsDir, banner.file));
  }

  await prisma.banner.createMany({
    data: banners.map((banner) => ({
      id: banner.id,
      title: banner.title,
      subtitle: banner.subtitle,
      image: `/uploads/banners/${banner.file}`,
      targetUrl: '/shop',
      type: banner.type,
      position: banner.type === BannerType.PRIMARY ? primaryPosition : banner.position,
      sortOrder: banner.type === BannerType.PRIMARY ? primaryPosition : banner.position,
      status: BannerStatus.ACTIVE,
      startsAt: null,
      endsAt: null,
    })),
  });

  console.log(`Seeded the primary homepage hero at position ${primaryPosition} and secondary positions 2–4.`);
}
