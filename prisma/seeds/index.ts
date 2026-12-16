import 'dotenv/config';
import { PrismaClient } from '../generated/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { seedAdmin } from './admin.seed';
import { seedJewelryTryOnDemo } from './jewelry-tryon-demo.seed';
import { seedPromoCarouselBanners } from './promo-carousel.seed';
import { seedHomepageBanners } from './homepage-banners.seed';
import { seedBrandLogos } from './brand-logos.seed';

const connectionString =
  process.env.DATABASE_URL || process.env['DATABASE_URL'];
if (!connectionString) {
  throw new Error('DATABASE_URL is not set');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Seeding database...');

  await seedAdmin(prisma);
  await seedJewelryTryOnDemo(prisma);
  await seedPromoCarouselBanners(prisma);
  await seedHomepageBanners(prisma);
  await seedBrandLogos(prisma);

  console.log('Database seeding completed!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
