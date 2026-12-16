import { copyFile, mkdir } from 'fs/promises';
import { join } from 'path';
import {
  PrismaClient,
  PromoCarouselBannerStatus,
} from '../generated/client';

const banners = [
  {
    id: 'promo-carousel-beauty-festival-2026',
    title: 'Beauty Festival',
    subtitle: 'Glamour Makeup Special · Buy 2, Get 1 Free',
    file: 'beauty-festival.png',
    position: 1,
  },
  {
    id: 'promo-carousel-skincare-glow-2026',
    title: 'Your Daily Glow',
    subtitle: 'Skincare essentials for your everyday routine',
    file: 'skincare-glow.png',
    position: 2,
  },
  {
    id: 'promo-carousel-jewelry-edit-2026',
    title: 'A Little Golden Moment',
    subtitle: 'Discover jewelry you will treasure',
    file: 'jewelry-edit.png',
    position: 3,
  },
  {
    id: 'promo-carousel-shopping-festival-2026',
    title: 'Shop More, Celebrate More',
    subtitle: 'Beauty, jewelry and more—find your favorites',
    file: 'shopping-festival.png',
    position: 4,
  },
] as const;

/** Adds four shared Home and Shop promo slides only to an empty carousel. */
export async function seedPromoCarouselBanners(prisma: PrismaClient) {
  const seededIds = banners.map(({ id }) => id);
  const existingCount = await prisma.promoCarouselBanner.count();

  if (existingCount) {
    const existingSeedCount = await prisma.promoCarouselBanner.count({
      where: { id: { in: seededIds } },
    });
    if (existingSeedCount === banners.length) {
      console.log('Promo carousel seed already exists; leaving managed banners unchanged.');
      return;
    }
    throw new Error(
      'Promo carousel already contains managed banners. Seed skipped to avoid replacing admin content.',
    );
  }

  const assetsDir = join(process.cwd(), 'prisma', 'seeds', 'assets', 'promo-carousel');
  const uploadsDir = join(process.cwd(), 'uploads', 'promo-carousel');
  await mkdir(uploadsDir, { recursive: true });

  for (const banner of banners) {
    await copyFile(join(assetsDir, banner.file), join(uploadsDir, banner.file));
  }

  await prisma.promoCarouselBanner.createMany({
    data: banners.map((banner) => ({
      id: banner.id,
      title: banner.title,
      subtitle: banner.subtitle,
      image: `/uploads/promo-carousel/${banner.file}`,
      targetUrl: '/shop',
      position: banner.position,
      sortOrder: banner.position,
      status: PromoCarouselBannerStatus.ACTIVE,
      startsAt: null,
      endsAt: null,
    })),
  });

  console.log(`Promo carousel seeded with ${banners.length} active Home and Shop banners.`);
}
