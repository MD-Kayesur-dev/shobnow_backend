DROP INDEX IF EXISTS "banners_type_position_key";

CREATE UNIQUE INDEX "banners_type_position_active_key"
ON "banners" ("type", "position")
WHERE "status" = 'ACTIVE';
