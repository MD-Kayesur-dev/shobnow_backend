ALTER TABLE "banners"
  ALTER COLUMN "position" DROP NOT NULL,
  ALTER COLUMN "position" DROP DEFAULT,
  ALTER COLUMN "sortOrder" DROP NOT NULL,
  ALTER COLUMN "sortOrder" DROP DEFAULT;

CREATE UNIQUE INDEX "banners_middle_single_active_key"
ON "banners" ("type")
WHERE "type" = 'MIDDLE' AND "status" = 'ACTIVE';
