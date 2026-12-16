ALTER TABLE "product_variants" RENAME COLUMN "productId" TO "product_id";
ALTER TABLE "product_variants" RENAME COLUMN "name" TO "variant_name";
ALTER TABLE "product_variants" RENAME COLUMN "price" TO "selling_price";
ALTER TABLE "product_variants" RENAME COLUMN "costPrice" TO "purchase_price";
ALTER TABLE "product_variants" RENAME COLUMN "stockQuantity" TO "stock_quantity";
ALTER TABLE "product_variants" RENAME COLUMN "weightUnit" TO "unit";
ALTER TABLE "product_variants" RENAME COLUMN "isDefault" TO "is_default";
ALTER TABLE "product_variants" RENAME COLUMN "isActive" TO "is_active";

UPDATE "product_variants"
SET "variant_name" = COALESCE("variant_name", "sku", 'Variant');

ALTER TABLE "product_variants"
  ALTER COLUMN "variant_name" SET NOT NULL,
  ADD COLUMN "color" VARCHAR(50),
  ADD COLUMN "size" VARCHAR(50),
  ADD COLUMN "volume" DECIMAL(10, 2),
  DROP COLUMN "barcode",
  DROP COLUMN "salePrice",
  DROP COLUMN "currencyCode",
  DROP COLUMN "lowStockThreshold",
  DROP COLUMN "trackInventory",
  DROP COLUMN "allowBackorder",
  DROP COLUMN "createdAt",
  DROP COLUMN "updatedAt";