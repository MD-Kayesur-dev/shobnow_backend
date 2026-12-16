CREATE TABLE "promo_bars" (
    "id" VARCHAR(20) NOT NULL DEFAULT 'main',
    "headline" VARCHAR(100) NOT NULL,
    "offer_text" VARCHAR(150),
    "delivery_text" VARCHAR(150),
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "starts_at" TIMESTAMP(3),
    "ends_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "promo_bars_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "promo_bars_is_active_starts_at_ends_at_idx" ON "promo_bars"("is_active", "starts_at", "ends_at");
