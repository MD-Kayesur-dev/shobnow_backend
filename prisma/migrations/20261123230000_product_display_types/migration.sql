ALTER TYPE "ProductStatus" ADD VALUE IF NOT EXISTS 'INACTIVE';

CREATE TYPE "ProductDisplayType" AS ENUM ('NORMAL', 'FEATURED', 'NEW_ARRIVAL');

ALTER TABLE "products"
ADD COLUMN "displayType" "ProductDisplayType" NOT NULL DEFAULT 'NORMAL';

UPDATE "products"
SET "displayType" = 'FEATURED'
WHERE "isFeatured" = true;