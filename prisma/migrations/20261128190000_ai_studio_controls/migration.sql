ALTER TABLE "user_saved_looks"
ADD COLUMN "is_favorite" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "ai_studio_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "supported_categories" TEXT[] NOT NULL DEFAULT ARRAY['EARRING', 'RING', 'NECKLACE', 'PENDANT', 'BRACELET', 'WATCH']::TEXT[],
    "daily_generation_limit" INTEGER NOT NULL DEFAULT 3,
    "generated_image_retention_days" INTEGER NOT NULL DEFAULT 30,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_studio_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ai_studio_settings_id_check" CHECK ("id" = 1),
    CONSTRAINT "ai_studio_settings_daily_limit_check" CHECK ("daily_generation_limit" BETWEEN 1 AND 100),
    CONSTRAINT "ai_studio_settings_retention_check" CHECK ("generated_image_retention_days" BETWEEN 1 AND 90)
);

INSERT INTO "ai_studio_settings" ("id", "updated_at") VALUES (1, CURRENT_TIMESTAMP);
