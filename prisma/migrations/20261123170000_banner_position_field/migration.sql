DROP INDEX "banners_type_sortOrder_key";
DROP INDEX "banners_type_status_sortOrder_idx";

ALTER TABLE "banners"
RENAME COLUMN "sortOrder" TO "position";

CREATE UNIQUE INDEX "banners_type_position_key"
ON "banners"("type", "position");

CREATE INDEX "banners_type_status_position_idx"
ON "banners"("type", "status", "position");
