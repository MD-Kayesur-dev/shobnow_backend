CREATE TYPE "BrandVerificationStatus" AS ENUM ('VERIFIED', 'UNVERIFIED');

ALTER TABLE "brands" RENAME COLUMN "logo" TO "logo_url";
ALTER TABLE "brands" RENAME COLUMN "createdAt" TO "created_at";

ALTER TABLE "brands"
  ADD COLUMN "country" VARCHAR(100),
  ADD COLUMN "website" VARCHAR(500),
  ADD COLUMN "description" TEXT,
  ADD COLUMN "verification_status" "BrandVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED';