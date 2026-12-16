CREATE TYPE "BannerType" AS ENUM ('PRIMARY', 'SECONDARY');
CREATE TYPE "BannerStatus" AS ENUM ('ACTIVE', 'DRAFT');

ALTER TABLE "banners"
ADD COLUMN "type" "BannerType",
ADD COLUMN "status" "BannerStatus";

UPDATE "banners"
SET
  "type" = CASE
    WHEN "placement" = 'HOME_HERO' THEN 'PRIMARY'::"BannerType"
    ELSE 'SECONDARY'::"BannerType"
  END,
  "status" = CASE
    WHEN "isActive" = true THEN 'ACTIVE'::"BannerStatus"
    ELSE 'DRAFT'::"BannerStatus"
  END;

ALTER TABLE "banners"
ALTER COLUMN "type" SET NOT NULL,
ALTER COLUMN "status" SET NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'ACTIVE';

DROP INDEX "banners_placement_isActive_sortOrder_idx";
ALTER TABLE "banners"
DROP COLUMN "placement",
DROP COLUMN "isActive";
DROP TYPE "BannerPlacement";

WITH "ranked_banners" AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "type"
      ORDER BY "sortOrder" ASC, "createdAt" ASC, "id" ASC
    ) AS "position"
  FROM "banners"
)
UPDATE "banners" AS banner
SET
  "sortOrder" = ranked_banners."position",
  "status" = CASE
    WHEN ranked_banners."position" > 4 THEN 'DRAFT'::"BannerStatus"
    ELSE banner."status"
  END
FROM "ranked_banners"
WHERE banner."id" = ranked_banners."id";

UPDATE "banners"
SET "startsAt" = NULL, "endsAt" = NULL
WHERE "type" = 'SECONDARY';

CREATE UNIQUE INDEX "banners_type_sortOrder_key"
ON "banners"("type", "sortOrder");
CREATE INDEX "banners_type_status_sortOrder_idx"
ON "banners"("type", "status", "sortOrder");
