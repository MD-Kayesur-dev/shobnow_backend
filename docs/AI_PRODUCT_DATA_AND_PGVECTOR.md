# Cosmetics search and jewelry try-on

This backend supports two authenticated customer flows:

1. Cosmetics search uses structured product and ingredient data, safety exclusions,
   and optional Gemini embeddings stored in PostgreSQL with pgvector.
2. Jewelry try-on queues a private image-generation job using an approved product
   reference image. Uploaded customer photos are kept outside `/uploads`, are
   streamed only through owner-checked endpoints, and are removed after processing.

The existing `Category` and `SubCategory` models remain unchanged. No seller table
was added. Shared catalog, variants, and product media remain the source of truth.

## Local setup

1. Start the repository's PostgreSQL and Redis containers, keeping the existing
   database volume:

   ```powershell
   docker compose --profile dev up -d postgres redis
   ```

2. Configure the backend `.env` with a Gemini API key for semantic indexing/search.
   Jewelry try-on is disabled by default. Only enable it after confirming that the
   selected Gemini account/tier and its data terms are suitable for customer photos:

   ```env
   GEMINI_API_KEY=your_key
   GEMINI_EMBEDDING_MODEL=gemini-embedding-2
   GEMINI_IMAGE_MODEL=gemini-3.1-flash-image
AI_SEMANTIC_SEARCH_ENABLED=false
   AI_PRIVATE_PROCESSING_CONFIRMED=false
   AI_TRYON_MAX_UPLOAD_BYTES=5242880
   AI_GENERATED_RETENTION_DAYS=30
   PRIVATE_UPLOAD_DIR=private-uploads
   ```

   `AI_SEMANTIC_SEARCH_ENABLED=true` sends cosmetic search text (which can contain
   sensitive skin concerns) to Gemini to create query embeddings; keep it off unless
   that transfer is disclosed and acceptable. Keyword/structured search works while
   it is off. `AI_PRIVATE_PROCESSING_CONFIRMED=true` is an operator confirmation, not a
   provider privacy control. Do not set it until the provider account/data handling
   terms have been reviewed. If third-party image processing is not acceptable,
   leave try-on disabled; product catalog and cosmetics structured search still work.

3. Apply the migration and generate Prisma Client:

   ```powershell
   npx prisma migrate deploy
   npx prisma generate
   npm run dev
   ```

   Migration: `prisma/migrations/20261124150000_product_ai_and_tryon/`. It enables
   the `vector` extension and adds product/ingredient/recommendation/consent/try-on
   data tables and the vector index. The migration has to be applied to the target
   database before these endpoints can use the new models.

## Admin: add and prepare a product

All admin endpoints use the existing Admin JWT authorization in Swagger (`Authorize`).

1. Create a catalog product using `POST /api/v1/admin/products`. Set
   `productCategory` to `COSMETICS` or `JEWELRY`, set price and inventory, and keep it
   `DRAFT` while entering/reviewing metadata. Existing category, subcategory and
   brand IDs can be used. Add variants and gallery media as needed.
2. For cosmetics, call `PUT /api/v1/admin/products/{id}/cosmetics`:

   ```json
   {
     "texture": "SERUM",
     "skinTypes": ["oily", "sensitive"],
     "concerns": ["acne", "uneven tone"],
     "benefits": ["hydration"],
     "usageInstructions": "Apply as directed on the product label.",
     "warnings": "Patch test first.",
     "ingredientsLabel": "Full manufacturer label text",
     "volume": 30,
     "volumeUnit": "ml",
     "ingredients": [
       { "name": "Niacinamide", "inciName": "Niacinamide", "isKeyIngredient": true, "evidenceStatus": "PENDING" }
     ],
     "skinCompatibility": [
       { "name": "oily", "level": "SUITABLE", "evidenceStatus": "PENDING" }
     ],
     "contraindications": []
   }
   ```

   Enter manufacturer-sourced facts. Leave `evidenceStatus` as `PENDING` until a
   person has checked the source. Recommendation results are not medical advice and
   incomplete ingredient data cannot prove that a product is safe for a user.

3. For jewelry, call `PUT /api/v1/admin/products/{id}/jewelry` with category, metal,
   purity, sizes, measurements, materials, gemstones, care, and authenticity details.
   Use variants for separately purchasable sizes/colors.
4. Upload one or more private reference photos with multipart form data to
   `POST /api/v1/admin/products/{id}/try-on-assets` (`image` file, optional
   `assetName`). Then review the asset IDs with
   `GET /api/v1/admin/products/{id}/try-on-assets`. Approve an appropriate asset by
   calling `PATCH /api/v1/admin/jewelry-try-on-assets/{assetId}` with
   `{ "isApproved": true, "isActive": true }`. Its file key is never returned.
5. Publish/activate the product using `PATCH /api/v1/admin/products/{id}` after
   product facts and photos are reviewed. To enable semantic matching, call
   `POST /api/v1/admin/products/{id}/ai-index` after adding or changing product data.

## Authenticated customer flow

These customer routes require a signed-in JWT. The product list/detail only returns
active, published and non-deleted items; purchase cost fields are not exposed.

| Route | Purpose |
| --- | --- |
| `GET /api/v1/store/products?category=COSMETICS&page=1&limit=20` | Browse active catalog |
| `GET /api/v1/store/products/{id-or-slug}` | Read product details and its reviewed catalog metadata |
| `POST /api/v1/ai/cosmetics/search` | Filter/rank cosmetics by query, skin type, concerns and excluded ingredients |
| `POST /api/v1/ai/jewelry/try-on` | Submit private JPEG/PNG photo and queue try-on |
| `GET /api/v1/ai/jewelry/try-on/{sessionId}` | Poll job status and retrieve owner-only image URL |
| `GET /api/v1/ai/jewelry/try-on/{sessionId}/images/{imageId}` | Stream image after checking session owner; no-store response |
| `POST /api/v1/ai/saved-looks` / `GET /api/v1/ai/saved-looks` | Save/list the current user's generated looks |
| `DELETE /api/v1/ai/jewelry/try-on/{sessionId}` | Revoke consent and permanently remove source/result files |

Cosmetics search example:

```json
{
  "query": "fragrance-free serum for oily sensitive skin",
  "skinType": "oily",
  "concerns": ["acne"],
  "excludeIngredients": ["fragrance"],
  "limit": 10
}
```

Try-on is multipart form data with `productId`, `consent=true`, optional
`includeFace=false`, and `photo` (maximum 5 MB, JPEG/PNG). The API returns a
`sessionId`; poll until `COMPLETED`, then request the image route using the same
Bearer token. The generated result is a visual preview, not a guarantee of exact
jewelry geometry, fit, authenticity, or final appearance.

## Search and data behavior

- Structured category/status and ingredient exclusions run in PostgreSQL first.
- If Gemini is configured and matching product embeddings exist, pgvector adds
  semantic candidates/ranking. Without the API key/indexed rows, keyword and
  structured search still works; it does not invent a product or ingredient.
- Re-run `POST /admin/products/{id}/ai-index` after changing recommendation-relevant
  product data. Unchanged product text is skipped by content hash.
- AI image inputs/results live under `PRIVATE_UPLOAD_DIR` outside the public static
  `/uploads` tree. Image endpoints require JWT ownership checks and use
  `Cache-Control: private, no-store`. Source photos are deleted after processing;
  generated images are cleaned up after the configured retention period unless
  explicitly saved. Back up and restrict access to the private directory in any
  deployment; this local filesystem storage is not shared across replicas.

## Design references

- Gemini image input and generation: <https://ai.google.dev/gemini-api/docs/image-generation>
- Gemini text embeddings: <https://ai.google.dev/gemini-api/docs/embeddings>
- Gemini API data use/pricing terms: <https://ai.google.dev/gemini-api/docs/pricing>
- Prisma PostgreSQL extension/raw SQL guidance: <https://www.prisma.io/docs/postgres/database/postgres-extensions>
- pgvector indexing and distance operators: <https://github.com/pgvector/pgvector>
