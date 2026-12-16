-- Normalize existing category sortOrder values to unique serials (1..n)
WITH ordered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY "sortOrder" ASC, "createdAt" ASC) AS rn
  FROM "categories"
)
UPDATE "categories" c
SET "sortOrder" = ordered.rn
FROM ordered
WHERE c.id = ordered.id;

-- Normalize existing sub-category sortOrder values per parent category
WITH ordered AS (
  SELECT id, ROW_NUMBER() OVER (
    PARTITION BY "categoryId"
    ORDER BY "sortOrder" ASC, "createdAt" ASC
  ) AS rn
  FROM "sub_categories"
)
UPDATE "sub_categories" sc
SET "sortOrder" = ordered.rn
FROM ordered
WHERE sc.id = ordered.id;

-- Drop defaults (sortOrder is always set by application logic)
ALTER TABLE "categories" ALTER COLUMN "sortOrder" DROP DEFAULT;
ALTER TABLE "sub_categories" ALTER COLUMN "sortOrder" DROP DEFAULT;

-- Unique constraints
CREATE UNIQUE INDEX "categories_sortOrder_key" ON "categories"("sortOrder");
CREATE UNIQUE INDEX "sub_categories_categoryId_sortOrder_key" ON "sub_categories"("categoryId", "sortOrder");
