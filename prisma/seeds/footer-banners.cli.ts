import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/client';
import { seedFooterBanners } from './footer-banners.seed';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is not set');

const databaseUrl = new URL(connectionString);
if (!['localhost', '127.0.0.1', '::1'].includes(databaseUrl.hostname)) {
  throw new Error('Footer banner demo seed only runs against a local database.');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

seedFooterBanners(prisma)
  .catch((error: unknown) => {
    console.error('Footer banner seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
