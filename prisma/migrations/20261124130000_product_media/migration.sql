-- Preserve existing product images while promoting the table to generic media.
CREATE TYPE "ProductMediaType" AS ENUM ('IMAGE', 'VIDEO', 'MODEL_3D');
CREATE TYPE "ProductImageRole" AS ENUM (
  'FRONT',
  'BACK',
  'SIDE',
  'DETAIL',
  'CLOSE_UP',
  'PACKAGING',
  'WORN_VIEW',
  'SCALE_REFERENCE'
);

ALTER TABLE "product_images" RENAME TO "product_media";
ALTER TABLE "product_media" RENAME COLUMN "productId" TO "product_id";
ALTER TABLE "product_media" RENAME COLUMN "variantId" TO "variant_id";
ALTER TABLE "product_media" RENAME COLUMN "imageUrl" TO "image_url";
ALTER TABLE "product_media" RENAME COLUMN "altText" TO "alt_text";
ALTER TABLE "product_media" RENAME COLUMN "isPrimary" TO "is_primary";
ALTER TABLE "product_media" RENAME COLUMN "sortOrder" TO "sort_order";
ALTER TABLE "product_media" RENAME COLUMN "createdAt" TO "created_at";

ALTER TABLE "product_media"
  ADD COLUMN "media_type" "ProductMediaType" NOT NULL DEFAULT 'IMAGE',
  ADD COLUMN "thumbnail_url" VARCHAR(1000),
  ADD COLUMN "image_role" "ProductImageRole";

ALTER INDEX "product_images_productId_sortOrder_idx"
  RENAME TO "product_media_product_id_sort_order_idx";
ALTER INDEX "product_images_variantId_idx"
  RENAME TO "product_media_variant_id_idx";
ALTER TABLE "product_media"
  RENAME CONSTRAINT "product_images_pkey" TO "product_media_pkey";
ALTER TABLE "product_media"
  RENAME CONSTRAINT "product_images_productId_fkey" TO "product_media_product_id_fkey";
ALTER TABLE "product_media"
  RENAME CONSTRAINT "product_images_variantId_fkey" TO "product_media_variant_id_fkey";
