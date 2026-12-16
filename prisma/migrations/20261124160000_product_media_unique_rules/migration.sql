-- Prevent duplicate gallery positions and allow at most one primary image per product.
DROP INDEX IF EXISTS "product_media_product_id_sort_order_idx";

CREATE UNIQUE INDEX "product_media_product_id_sort_order_key"
  ON "product_media"("product_id", "sort_order");

CREATE UNIQUE INDEX "product_media_one_primary_per_product_key"
  ON "product_media"("product_id")
  WHERE "is_primary" = true;
