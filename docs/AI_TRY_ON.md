# AI Try-On and saved looks

## Current scope

The working image generation path supports authenticated customers and jewelry products whose verified `JewelryDetail.category` is supported and which have an active, admin-approved `JewelryTryOnAsset`. Supported placements are earrings, rings, necklaces, pendants, bracelets, and watches. Nose pins, multi-area jewelry sets, and cosmetic shade rendering do not yet have generation pipelines; those products do not show the try-on action. The cosmetics assistant remains a separate catalog consultation experience and must not be presented as a cosmetic try-on.

The public product response exposes only approved reference asset IDs and optional variant IDs for eligibility. Private catalog reference images are never returned to customers. A variant-specific asset can be uploaded with `variantId`; a product-level reference asset may be used as a fallback. The generation request persists the selected variant ID and queues the matching approved reference.

The product detail action opens the separate `/ai-try-on` studio. It uses live storefront products and reviews, keeps generated previews in the customer's session gallery, and links saved looks to `/user-dashboard/ai-looks`. The admin dashboard's **AI Try-On Studio** page uploads and reviews private references, controls supported placements, feature availability, daily generation limit, and unsaved image retention. It also shows aggregated session/image/save/failure counts and top tried products. Admin analytics never include customer photos.

## Configuration

Set these backend environment variables before enabling generation:

```env
GEMINI_API_KEY=<server-side API key>
GEMINI_IMAGE_MODEL=gemini-3.1-flash-image
AI_PRIVATE_PROCESSING_CONFIRMED=true
AI_TRYON_MAX_UPLOAD_BYTES=5242880
AI_GENERATED_RETENTION_DAYS=30
PRIVATE_UPLOAD_DIR=private-uploads
```

Keep the provider key on the server. `AI_PRIVATE_PROCESSING_CONFIRMED` must remain `false` until the operator has reviewed the provider's current data terms and disclosed photo processing to customers. The local private filesystem storage service is used by default; production deployments should mount a private persistent volume or replace this service with private object storage. It must not be served from the public uploads directory.

## Product setup

For the local Geometric Bar Stud Earrings sample, run `npm run prisma:seed:jewelry-detail-demo`. This copies the existing sample catalog image into private storage and registers it as an approved demo reference. The command requires that the catalog product already exists and is intended for local demo data.

1. Add verified jewelry metadata with `PUT /api/v1/admin/products/:id/jewelry` and set the correct category.
2. Upload a clean product reference image with `POST /api/v1/admin/products/:id/try-on-assets` (`image`, optional `assetName`, optional `variantId`).
3. Review and approve the image with `PATCH /api/v1/admin/jewelry-try-on-assets/:assetId` using `{ "isApproved": true, "isActive": true }`.
4. Customers submit `POST /api/v1/ai/jewelry/try-on` with their photo, product ID, selected variant ID, and explicit consent. The asynchronous status route is returned by the endpoint.
5. Admins can review controls and analytics at `GET /api/v1/admin/ai/try-on/dashboard` and update settings with `PATCH /api/v1/admin/ai/try-on/settings`.
6. Customers can mark a saved look as a favorite with `PATCH /api/v1/ai/saved-looks/:id/favorite`.

## Photo handling and retention

Customer photos can be JPEG or PNG up to 10 MiB (configurable with `AI_TRYON_MAX_UPLOAD_BYTES`), at most 12,000 pixels per side / 40 megapixels. The original pixel dimensions are preserved; EXIF and common text metadata chunks are removed before storage. Generated previews request 4K output from the configured image model. Customer originals are private and deleted after successful processing; failed or abandoned uploads expire after 24 hours. Unsaved generated images use the admin-configured retention setting (environment fallback `AI_GENERATED_RETENTION_DAYS`) (default 30, bounded to 1–90 days). Saving a look explicitly promotes its image to the saved retention policy; cleanup continues to retain it while a saved-look row exists. Deleting the saved look deletes its private image when no other saved row references it.

All image reads verify the authenticated owner and use `private, no-store` response headers. The current API requires authentication for generation and does not provide guest generation, cancellation, or provider-independent generation. Provider readiness and a configured queue are required; no generated image is simulated when those services are unavailable.

## Remaining work

The current pipeline does not provide makeup generation, anonymous sessions, nose-pin or jewelry-set placement, generation cancellation, multi-image batching, provider-reported cost tracking, or try-on-attributed purchase conversion analytics. The UI does not invent generated previews, reviews, discounts, costs, or conversion figures. Do not enable unsupported categories by inferring them from product names.
