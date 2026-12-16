ALTER TABLE "ai_studio_settings"
  ALTER COLUMN "supported_categories"
  SET DEFAULT ARRAY['EARRING', 'RING', 'NECKLACE', 'PENDANT', 'BRACELET', 'ANKLET', 'WATCH']::TEXT[];

UPDATE "ai_studio_settings"
SET "supported_categories" = array_append("supported_categories", 'ANKLET')
WHERE NOT ('ANKLET' = ANY("supported_categories"));
