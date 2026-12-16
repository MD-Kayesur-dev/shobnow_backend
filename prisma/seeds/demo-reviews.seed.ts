import 'dotenv/config';
import { PrismaClient, UserRole, UserStatus } from '../generated/client';
import { PrismaPg } from '@prisma/adapter-pg';

const DEMO_REVIEWS = [
  {
    email: 'demo-review-01@example.test',
    name: 'Demo Customer 01',
    sku: 'SNS-EAR-BAR-01',
    rating: 5,
    title: 'A simple everyday pair',
    comment: 'The clean bar shape feels easy to style with my everyday outfits. The polished finish catches the light nicely.',
    daysAgo: 1,
  },
  {
    email: 'demo-review-02@example.test',
    name: 'Demo Customer 02',
    sku: 'SNS-EAR-DROP-CZ-01',
    rating: 5,
    title: 'Lovely evening detail',
    comment: 'These have a delicate sparkle and look elegant without feeling too bold. They made a nice finishing touch.',
    daysAgo: 2,
  },
  {
    email: 'demo-review-03@example.test',
    name: 'Demo Customer 03',
    sku: 'TO-HA-B5-ORIG',
    rating: 4,
    title: 'Layers comfortably',
    comment: 'The lightweight texture layers comfortably with the rest of my routine. I like that a small amount spreads easily.',
    daysAgo: 3,
  },
  {
    email: 'demo-review-04@example.test',
    name: 'Demo Customer 04',
    sku: 'TO-NIA-ZINC',
    rating: 5,
    title: 'Easy to fit into my routine',
    comment: 'The dropper is convenient and the serum feels light on my skin. The simple packaging is easy to keep on my shelf.',
    daysAgo: 4,
  },
  {
    email: 'demo-review-05@example.test',
    name: 'Demo Customer 05',
    sku: 'SNS-NECK-CABLE-01',
    rating: 5,
    title: 'An easy layering piece',
    comment: 'The chain has a neat, understated look and sits nicely with a small pendant. It is easy to pair with other jewelry.',
    daysAgo: 5,
  },
  {
    email: 'demo-review-06@example.test',
    name: 'Demo Customer 06',
    sku: 'TO-NMF-HA',
    rating: 4,
    title: 'A comfortable cream texture',
    comment: 'The cream feels smooth and comfortable to apply. I like the simple jar and the soft finish it leaves.',
    daysAgo: 6,
  },
  {
    email: 'demo-review-07@example.test',
    name: 'Demo Customer 07',
    sku: 'SNS-ANKLET-CHAIN-01',
    rating: 5,
    title: 'Subtle and pretty',
    comment: 'The fine chain gives a subtle detail and the small extender makes it easier to adjust the fit.',
    daysAgo: 7,
  },
  {
    email: 'demo-review-08@example.test',
    name: 'Demo Customer 08',
    sku: 'TO-SQUALANE-CLEANSER',
    rating: 4,
    title: 'Nice, simple cleanser',
    comment: 'The tube is easy to use and the cleanser has a smooth texture. It fits neatly into a travel bag.',
    daysAgo: 8,
  },
] as const;

async function seedDemoReviews() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is not configured.');
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed demo reviews in production.');
  }
  const databaseUrl = new URL(connectionString);
  if (
    !['localhost', '127.0.0.1', '::1'].includes(databaseUrl.hostname) ||
    databaseUrl.pathname !== '/mydb'
  ) {
    throw new Error('Refusing to seed reviews outside the local mydb database.');
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const products = await prisma.product.findMany({
      where: {
        isDeleted: false,
        sku: { in: DEMO_REVIEWS.map((review) => review.sku) },
      },
      select: { id: true, sku: true },
    });
    const productsBySku = new Map(products.map((product) => [product.sku, product]));
    const missing = DEMO_REVIEWS.filter((review) => !productsBySku.has(review.sku));
    if (missing.length) {
      throw new Error(`Products missing from local catalog: ${missing.map((review) => review.sku).join(', ')}`);
    }

    for (const review of DEMO_REVIEWS) {
      const product = productsBySku.get(review.sku)!;
      const user = await prisma.user.upsert({
        where: { email: review.email },
        update: { name: review.name, role: UserRole.USER, status: UserStatus.ACTIVE },
        create: {
          email: review.email,
          name: review.name,
          role: UserRole.USER,
          status: UserStatus.ACTIVE,
        },
        select: { id: true },
      });
      const createdAt = new Date(Date.now() - review.daysAgo * 24 * 60 * 60 * 1000);
      await prisma.productReview.upsert({
        where: { productId_userId: { productId: product.id, userId: user.id } },
        update: {
          rating: review.rating,
          title: review.title,
          comment: review.comment,
          isVerifiedPurchase: false,
          createdAt,
        },
        create: {
          productId: product.id,
          userId: user.id,
          rating: review.rating,
          title: review.title,
          comment: review.comment,
          isVerifiedPurchase: false,
          createdAt,
        },
      });
    }

    console.log(`Seeded ${DEMO_REVIEWS.length} clearly labeled demo reviews.`);
  } finally {
    await prisma.$disconnect();
  }
}

void seedDemoReviews().catch((error: unknown) => {
  console.error(
    'Demo review seed failed:',
    error instanceof Error ? error.message : 'unknown error',
  );
  process.exitCode = 1;
});
