-- Move product SEO fields into their own one-to-one table without dropping existing values.
CREATE TABLE "product_metadata" (
  "id" TEXT NOT NULL,
  "product_id" TEXT NOT NULL,
  "meta_title" VARCHAR(200),
  "meta_description" VARCHAR(500),
  "meta_keywords" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "product_metadata_pkey" PRIMARY KEY ("id")
);

INSERT INTO "product_metadata" (
  "id", "product_id", "meta_title", "meta_description", "meta_keywords", "created_at", "updated_at"
)
SELECT gen_random_uuid()::text, "id", "metaTitle", "metaDescription", "metaKeywords", "created_at", "updated_at"
FROM "products"
WHERE "metaTitle" IS NOT NULL OR "metaDescription" IS NOT NULL OR cardinality("metaKeywords") > 0;

CREATE UNIQUE INDEX "product_metadata_product_id_key" ON "product_metadata"("product_id");
ALTER TABLE "product_metadata" ADD CONSTRAINT "product_metadata_product_id_fkey"
  FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "products" DROP COLUMN "metaTitle", DROP COLUMN "metaDescription", DROP COLUMN "metaKeywords";
