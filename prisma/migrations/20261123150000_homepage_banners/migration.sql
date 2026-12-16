CREATE TYPE "BannerPlacement" AS ENUM ('HOME_HERO', 'HOME_SIDE', 'HOME_BOTTOM');

CREATE TABLE "banners" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(150),
    "subtitle" VARCHAR(300),
    "image" VARCHAR(1000) NOT NULL,
    "targetUrl" VARCHAR(1000),
    "placement" "BannerPlacement" NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "banners_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "banners_placement_isActive_sortOrder_idx"
ON "banners"("placement", "isActive", "sortOrder");

CREATE INDEX "banners_startsAt_endsAt_idx"
ON "banners"("startsAt", "endsAt");
