CREATE TYPE "ProductCategoryType" AS ENUM ('JEWELRY', 'COSMETICS');
CREATE TYPE "ProductCondition" AS ENUM ('NEW', 'USED');
CREATE TYPE "ProductAuthenticityType" AS ENUM ('ORIGINAL', 'INSPIRED', 'MASTER_COPY', 'REPLICA', 'UNBRANDED');

ALTER TABLE "products"
  ALTER COLUMN "shortDescription" TYPE TEXT,
  ADD COLUMN "product_type" "ProductCategoryType",
  ADD COLUMN "condition" "ProductCondition",
  ADD COLUMN "authenticity_type" "ProductAuthenticityType",
  ADD COLUMN "authenticity_verified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "country_of_origin" VARCHAR(100),
  ADD COLUMN "manufacturer" VARCHAR(200),
  ADD COLUMN "seller_name" VARCHAR(150);