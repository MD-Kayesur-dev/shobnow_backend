ALTER TABLE "banners"
ADD COLUMN "sortOrder" INTEGER;

UPDATE "banners"
SET "sortOrder" = "position";

ALTER TABLE "banners"
ALTER COLUMN "sortOrder" SET NOT NULL,
ALTER COLUMN "sortOrder" SET DEFAULT 1;

CREATE INDEX "banners_type_status_sortOrder_idx"
ON "banners"("type", "status", "sortOrder");
