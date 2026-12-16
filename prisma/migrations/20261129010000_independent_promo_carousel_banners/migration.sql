CREATE TYPE "PromoCarouselBannerStatus" AS ENUM ('ACTIVE', 'DRAFT');

CREATE TABLE "promo_carousel_banners" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(150),
    "subtitle" VARCHAR(300),
    "image" VARCHAR(1000) NOT NULL,
    "targetUrl" VARCHAR(1000),
    "position" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 1,
    "status" "PromoCarouselBannerStatus" NOT NULL DEFAULT 'ACTIVE',
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "promo_carousel_banners_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "promo_carousel_banners_status_position_idx" ON "promo_carousel_banners"("status", "position");
CREATE INDEX "promo_carousel_banners_status_sortOrder_idx" ON "promo_carousel_banners"("status", "sortOrder");
CREATE INDEX "promo_carousel_banners_startsAt_endsAt_idx" ON "promo_carousel_banners"("startsAt", "endsAt");
