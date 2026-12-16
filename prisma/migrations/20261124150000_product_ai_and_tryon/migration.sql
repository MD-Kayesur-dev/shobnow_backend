CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "CosmeticTexture" AS ENUM ('CREAM', 'GEL', 'SERUM', 'OIL', 'LOTION', 'POWDER', 'BALM', 'SPRAY', 'LIQUID', 'OTHER');

-- CreateEnum
CREATE TYPE "CompatibilityLevel" AS ENUM ('SUITABLE', 'CAUTION', 'NOT_RECOMMENDED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "EvidenceStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "JewelryCategory" AS ENUM ('RING', 'NECKLACE', 'EARRING', 'BRACELET', 'ANKLET', 'PENDANT', 'BROOCH', 'WATCH', 'OTHER');

-- CreateEnum
CREATE TYPE "JewelryMaterialType" AS ENUM ('METAL', 'GEMSTONE', 'PEARL', 'ENAMEL', 'OTHER');

-- CreateEnum
CREATE TYPE "AiSessionStatus" AS ENUM ('CREATED', 'PROCESSING', 'COMPLETED', 'FAILED', 'EXPIRED', 'DELETED');

-- CreateEnum
CREATE TYPE "AiSessionMode" AS ENUM ('JEWELRY_TRY_ON', 'OUTFIT_RECOMMENDATION', 'COSMETIC_RECOMMENDATION', 'MIXED_RECOMMENDATION');

-- CreateEnum
CREATE TYPE "ImageConsentPurpose" AS ENUM ('JEWELRY_TRY_ON', 'OUTFIT_RECOMMENDATION', 'PROFILE');

-- CreateEnum
CREATE TYPE "ImageConsentStatus" AS ENUM ('GRANTED', 'REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "MediaAssetStatus" AS ENUM ('UPLOADED', 'PROCESSING', 'READY', 'FAILED', 'DELETED');

-- CreateEnum
CREATE TYPE "DataUpdateStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DataSourceType" AS ENUM ('MANUFACTURER', 'BRAND', 'REGULATORY', 'SUPPLIER', 'ADMIN', 'AI_SUGGESTED', 'OTHER');

-- CreateTable
CREATE TABLE "cosmetic_details" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "texture" "CosmeticTexture",
    "skin_types" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "concerns" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "benefits" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "usage_instructions" TEXT,
    "warnings" TEXT,
    "ingredients_label" TEXT,
    "fragrance_free" BOOLEAN,
    "alcohol_free" BOOLEAN,
    "vegan" BOOLEAN,
    "cruelty_free" BOOLEAN,
    "volume" DECIMAL(10,2),
    "volume_unit" VARCHAR(20),
    "shelf_life_months" INTEGER,
    "data_verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cosmetic_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ingredients" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "inci_name" VARCHAR(220),
    "slug" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "functions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "safety_notes" TEXT,
    "allergen" BOOLEAN NOT NULL DEFAULT false,
    "data_verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ingredients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_ingredients" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "ingredient_id" TEXT NOT NULL,
    "concentration" DECIMAL(7,4),
    "concentration_unit" VARCHAR(20),
    "ingredient_role" VARCHAR(80),
    "is_key_ingredient" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "evidence_status" "EvidenceStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_ingredients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skin_types" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "skin_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skin_concerns" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "skin_concerns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_skin_compatibility" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "skin_type_id" TEXT NOT NULL,
    "compatibility" "CompatibilityLevel" NOT NULL DEFAULT 'UNKNOWN',
    "notes" TEXT,
    "evidence_status" "EvidenceStatus" NOT NULL DEFAULT 'PENDING',
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_skin_compatibility_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_concern_compatibility" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "concern_id" TEXT NOT NULL,
    "compatibility" "CompatibilityLevel" NOT NULL DEFAULT 'UNKNOWN',
    "notes" TEXT,
    "evidence_status" "EvidenceStatus" NOT NULL DEFAULT 'PENDING',
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_concern_compatibility_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_contraindications" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "condition" VARCHAR(120) NOT NULL,
    "note" TEXT NOT NULL,
    "evidence_status" "EvidenceStatus" NOT NULL DEFAULT 'PENDING',
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_contraindications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_batches" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "batch_code" VARCHAR(100) NOT NULL,
    "manufactured_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "received_at" TIMESTAMP(3),
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_profiles" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_skin_profiles" (
    "id" TEXT NOT NULL,
    "customer_profile_id" TEXT NOT NULL,
    "primary_skin_type_id" TEXT,
    "sensitivity_level" INTEGER,
    "allergies" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "excluded_ingredients" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_skin_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_skin_concerns" (
    "id" TEXT NOT NULL,
    "customer_skin_profile_id" TEXT NOT NULL,
    "concern_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_skin_concerns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_style_profiles" (
    "id" TEXT NOT NULL,
    "customer_profile_id" TEXT NOT NULL,
    "preferred_styles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferred_colors" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferred_metals" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferred_occasions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_style_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_measurements" (
    "id" TEXT NOT NULL,
    "customer_profile_id" TEXT NOT NULL,
    "measurement_type" VARCHAR(80) NOT NULL,
    "value" DECIMAL(10,3) NOT NULL,
    "unit" VARCHAR(20) NOT NULL,
    "notes" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_measurements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_image_consents" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "visitor_id" VARCHAR(64),
    "purpose" "ImageConsentPurpose" NOT NULL,
    "status" "ImageConsentStatus" NOT NULL DEFAULT 'GRANTED',
    "policy_version" VARCHAR(40) NOT NULL,
    "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_image_consents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_uploaded_images" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "visitor_id" VARCHAR(64),
    "consent_id" TEXT NOT NULL,
    "image_url" VARCHAR(1000) NOT NULL,
    "thumbnail_url" VARCHAR(1000),
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "checksum" VARCHAR(128),
    "status" "MediaAssetStatus" NOT NULL DEFAULT 'UPLOADED',
    "captured_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_uploaded_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_try_on_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "visitor_id" VARCHAR(64),
    "source_image_id" TEXT,
    "mode" "AiSessionMode" NOT NULL DEFAULT 'JEWELRY_TRY_ON',
    "status" "AiSessionStatus" NOT NULL DEFAULT 'CREATED',
    "provider" VARCHAR(100),
    "model" VARCHAR(150),
    "prompt_version" VARCHAR(80),
    "options" JSONB,
    "error_code" VARCHAR(100),
    "error_message" VARCHAR(1000),
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_try_on_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_try_on_session_products" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "variant_id" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_try_on_session_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_generated_images" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "image_url" VARCHAR(1000) NOT NULL,
    "thumbnail_url" VARCHAR(1000),
    "mime_type" VARCHAR(100),
    "width" INTEGER,
    "height" INTEGER,
    "status" "MediaAssetStatus" NOT NULL DEFAULT 'READY',
    "provider_asset_id" VARCHAR(255),
    "metadata" JSONB,
    "expires_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_generated_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_generated_image_products" (
    "id" TEXT NOT NULL,
    "generated_image_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "variant_id" TEXT,
    "placement_data" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_generated_image_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_saved_looks" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "session_id" TEXT,
    "generated_image_id" TEXT,
    "title" VARCHAR(150),
    "notes" VARCHAR(1000),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_saved_looks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recommendation_rules" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "category" VARCHAR(80) NOT NULL,
    "conditions" JSONB NOT NULL,
    "outcome" JSONB NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recommendation_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_embeddings" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "model" VARCHAR(150) NOT NULL,
    "dimensions" INTEGER NOT NULL DEFAULT 768,
    "content_hash" CHAR(64) NOT NULL,
    "embedding_version" INTEGER NOT NULL DEFAULT 1,
    "embedding" vector(768),
    "embedded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_embeddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_recommendation_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "visitor_id" VARCHAR(64),
    "mode" "AiSessionMode" NOT NULL,
    "query" TEXT NOT NULL,
    "filters" JSONB,
    "provider" VARCHAR(100),
    "model" VARCHAR(150),
    "status" "AiSessionStatus" NOT NULL DEFAULT 'CREATED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_recommendation_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_recommendation_results" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "score" DECIMAL(8,6),
    "reason" TEXT,
    "factors" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_recommendation_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_sources" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "type" "DataSourceType" NOT NULL DEFAULT 'OTHER',
    "organization" VARCHAR(180),
    "source_url" VARCHAR(1000),
    "license" VARCHAR(500),
    "trust_level" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_data_versions" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "data_source_id" TEXT,
    "version" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "change_note" TEXT,
    "verified_by" VARCHAR(100),
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_data_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_data_evidence" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "ingredient_id" TEXT,
    "data_source_id" TEXT NOT NULL,
    "version_id" TEXT,
    "field_name" VARCHAR(120) NOT NULL,
    "asserted_value" JSONB NOT NULL,
    "status" "EvidenceStatus" NOT NULL DEFAULT 'PENDING',
    "citation" VARCHAR(1000),
    "reviewed_by" VARCHAR(100),
    "reviewed_at" TIMESTAMP(3),
    "valid_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_data_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_update_jobs" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "data_source_id" TEXT,
    "status" "DataUpdateStatus" NOT NULL DEFAULT 'QUEUED',
    "scope" JSONB,
    "summary" JSONB,
    "error" TEXT,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_update_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jewelry_details" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "category" "JewelryCategory",
    "metal_type" VARCHAR(100),
    "metal_purity" VARCHAR(50),
    "plating" VARCHAR(100),
    "finish" VARCHAR(100),
    "style" VARCHAR(100),
    "gender" VARCHAR(50),
    "occasion" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "care_instructions" TEXT,
    "authenticity_notes" TEXT,
    "data_verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "jewelry_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jewelry_measurements" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "variant_id" TEXT,
    "jewelry_detail_id" TEXT,
    "measurement_type" VARCHAR(80) NOT NULL,
    "value" DECIMAL(10,3) NOT NULL,
    "unit" VARCHAR(20) NOT NULL,
    "notes" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "jewelry_measurements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jewelry_size_options" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "variant_id" TEXT,
    "jewelry_detail_id" TEXT,
    "label" VARCHAR(80) NOT NULL,
    "value" VARCHAR(80) NOT NULL,
    "region" VARCHAR(50),
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "jewelry_size_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jewelry_materials" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "type" "JewelryMaterialType" NOT NULL DEFAULT 'OTHER',
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "jewelry_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_jewelry_materials" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "variant_id" TEXT,
    "jewelry_detail_id" TEXT,
    "material_id" TEXT NOT NULL,
    "percentage" DECIMAL(5,2),
    "is_main_material" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_jewelry_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gemstones" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gemstones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_gemstones" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "variant_id" TEXT,
    "jewelry_detail_id" TEXT,
    "gemstone_id" TEXT NOT NULL,
    "cut" VARCHAR(80),
    "carat" DECIMAL(8,3),
    "color" VARCHAR(50),
    "clarity" VARCHAR(50),
    "is_lab_grown" BOOLEAN,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_gemstones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "style_attributes" (
    "id" TEXT NOT NULL,
    "group" VARCHAR(80) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "style_attributes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_style_tags" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "style_attribute_id" TEXT NOT NULL,
    "confidence" DECIMAL(4,3),
    "evidence_status" "EvidenceStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_style_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outfit_templates" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "image_url" VARCHAR(1000) NOT NULL,
    "thumbnail_url" VARCHAR(1000),
    "gender" VARCHAR(50),
    "occasion" VARCHAR(100),
    "style_tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "includes_face" BOOLEAN NOT NULL DEFAULT false,
    "license_reference" VARCHAR(500),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outfit_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outfit_image_regions" (
    "id" TEXT NOT NULL,
    "outfit_template_id" TEXT NOT NULL,
    "region_key" VARCHAR(80) NOT NULL,
    "label" VARCHAR(120),
    "region_data" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outfit_image_regions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jewelry_try_on_assets" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "variant_id" TEXT,
    "asset_name" VARCHAR(150),
    "asset_url" VARCHAR(1000) NOT NULL,
    "thumbnail_url" VARCHAR(1000),
    "mask_url" VARCHAR(1000),
    "asset_type" VARCHAR(30) NOT NULL DEFAULT 'IMAGE',
    "anchor_data" JSONB,
    "processor" VARCHAR(100),
    "processor_version" VARCHAR(80),
    "is_approved" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "jewelry_try_on_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cosmetic_details_product_id_key" ON "cosmetic_details"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "ingredients_name_key" ON "ingredients"("name");

-- CreateIndex
CREATE UNIQUE INDEX "ingredients_inci_name_key" ON "ingredients"("inci_name");

-- CreateIndex
CREATE UNIQUE INDEX "ingredients_slug_key" ON "ingredients"("slug");

-- CreateIndex
CREATE INDEX "ingredients_name_idx" ON "ingredients"("name");

-- CreateIndex
CREATE INDEX "product_ingredients_ingredient_id_idx" ON "product_ingredients"("ingredient_id");

-- CreateIndex
CREATE INDEX "product_ingredients_product_id_sort_order_idx" ON "product_ingredients"("product_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "product_ingredients_product_id_ingredient_id_key" ON "product_ingredients"("product_id", "ingredient_id");

-- CreateIndex
CREATE UNIQUE INDEX "skin_types_name_key" ON "skin_types"("name");

-- CreateIndex
CREATE UNIQUE INDEX "skin_types_slug_key" ON "skin_types"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "skin_concerns_name_key" ON "skin_concerns"("name");

-- CreateIndex
CREATE UNIQUE INDEX "skin_concerns_slug_key" ON "skin_concerns"("slug");

-- CreateIndex
CREATE INDEX "product_skin_compatibility_skin_type_id_compatibility_idx" ON "product_skin_compatibility"("skin_type_id", "compatibility");

-- CreateIndex
CREATE UNIQUE INDEX "product_skin_compatibility_product_id_skin_type_id_key" ON "product_skin_compatibility"("product_id", "skin_type_id");

-- CreateIndex
CREATE INDEX "product_concern_compatibility_concern_id_compatibility_idx" ON "product_concern_compatibility"("concern_id", "compatibility");

-- CreateIndex
CREATE UNIQUE INDEX "product_concern_compatibility_product_id_concern_id_key" ON "product_concern_compatibility"("product_id", "concern_id");

-- CreateIndex
CREATE INDEX "product_contraindications_condition_idx" ON "product_contraindications"("condition");

-- CreateIndex
CREATE UNIQUE INDEX "product_contraindications_product_id_condition_key" ON "product_contraindications"("product_id", "condition");

-- CreateIndex
CREATE INDEX "product_batches_expires_at_idx" ON "product_batches"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "product_batches_product_id_batch_code_key" ON "product_batches"("product_id", "batch_code");

-- CreateIndex
CREATE UNIQUE INDEX "customer_profiles_user_id_key" ON "customer_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_skin_profiles_customer_profile_id_key" ON "customer_skin_profiles"("customer_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_skin_concerns_customer_skin_profile_id_concern_id_key" ON "customer_skin_concerns"("customer_skin_profile_id", "concern_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_style_profiles_customer_profile_id_key" ON "customer_style_profiles"("customer_profile_id");

-- CreateIndex
CREATE INDEX "customer_measurements_customer_profile_id_measurement_type_idx" ON "customer_measurements"("customer_profile_id", "measurement_type");

-- CreateIndex
CREATE INDEX "user_image_consents_user_id_status_purpose_idx" ON "user_image_consents"("user_id", "status", "purpose");

-- CreateIndex
CREATE INDEX "user_image_consents_visitor_id_status_purpose_idx" ON "user_image_consents"("visitor_id", "status", "purpose");

-- CreateIndex
CREATE INDEX "user_uploaded_images_user_id_created_at_idx" ON "user_uploaded_images"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "user_uploaded_images_visitor_id_created_at_idx" ON "user_uploaded_images"("visitor_id", "created_at");

-- CreateIndex
CREATE INDEX "user_uploaded_images_status_expires_at_idx" ON "user_uploaded_images"("status", "expires_at");

-- CreateIndex
CREATE INDEX "ai_try_on_sessions_user_id_created_at_idx" ON "ai_try_on_sessions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_try_on_sessions_visitor_id_created_at_idx" ON "ai_try_on_sessions"("visitor_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_try_on_sessions_status_created_at_idx" ON "ai_try_on_sessions"("status", "created_at");

-- CreateIndex
CREATE INDEX "ai_try_on_session_products_product_id_idx" ON "ai_try_on_session_products"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_try_on_session_products_session_id_product_id_variant_id_key" ON "ai_try_on_session_products"("session_id", "product_id", "variant_id");

-- CreateIndex
CREATE INDEX "ai_generated_images_session_id_created_at_idx" ON "ai_generated_images"("session_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_generated_images_status_expires_at_idx" ON "ai_generated_images"("status", "expires_at");

-- CreateIndex
CREATE INDEX "ai_generated_image_products_product_id_idx" ON "ai_generated_image_products"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_generated_image_products_generated_image_id_product_id_v_key" ON "ai_generated_image_products"("generated_image_id", "product_id", "variant_id");

-- CreateIndex
CREATE INDEX "user_saved_looks_user_id_created_at_idx" ON "user_saved_looks"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "recommendation_rules_name_key" ON "recommendation_rules"("name");

-- CreateIndex
CREATE INDEX "recommendation_rules_category_is_active_priority_idx" ON "recommendation_rules"("category", "is_active", "priority");

-- CreateIndex
CREATE INDEX "product_embeddings_content_hash_idx" ON "product_embeddings"("content_hash");

-- CreateIndex
CREATE UNIQUE INDEX "product_embeddings_product_id_model_embedding_version_key" ON "product_embeddings"("product_id", "model", "embedding_version");

-- CreateIndex
CREATE INDEX "ai_recommendation_sessions_user_id_created_at_idx" ON "ai_recommendation_sessions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_recommendation_sessions_visitor_id_created_at_idx" ON "ai_recommendation_sessions"("visitor_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_recommendation_results_product_id_idx" ON "ai_recommendation_results"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_recommendation_results_session_id_rank_key" ON "ai_recommendation_results"("session_id", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "data_sources_name_key" ON "data_sources"("name");

-- CreateIndex
CREATE INDEX "product_data_versions_product_id_created_at_idx" ON "product_data_versions"("product_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "product_data_versions_product_id_version_key" ON "product_data_versions"("product_id", "version");

-- CreateIndex
CREATE INDEX "product_data_evidence_product_id_field_name_status_idx" ON "product_data_evidence"("product_id", "field_name", "status");

-- CreateIndex
CREATE INDEX "product_data_evidence_ingredient_id_status_idx" ON "product_data_evidence"("ingredient_id", "status");

-- CreateIndex
CREATE INDEX "product_data_evidence_data_source_id_idx" ON "product_data_evidence"("data_source_id");

-- CreateIndex
CREATE INDEX "data_update_jobs_status_created_at_idx" ON "data_update_jobs"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "jewelry_details_product_id_key" ON "jewelry_details"("product_id");

-- CreateIndex
CREATE INDEX "jewelry_measurements_product_id_measurement_type_idx" ON "jewelry_measurements"("product_id", "measurement_type");

-- CreateIndex
CREATE INDEX "jewelry_measurements_variant_id_idx" ON "jewelry_measurements"("variant_id");

-- CreateIndex
CREATE INDEX "jewelry_size_options_product_id_sort_order_idx" ON "jewelry_size_options"("product_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "jewelry_size_options_product_id_label_value_key" ON "jewelry_size_options"("product_id", "label", "value");

-- CreateIndex
CREATE UNIQUE INDEX "jewelry_materials_name_key" ON "jewelry_materials"("name");

-- CreateIndex
CREATE INDEX "product_jewelry_materials_material_id_idx" ON "product_jewelry_materials"("material_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_jewelry_materials_product_id_variant_id_material_id_key" ON "product_jewelry_materials"("product_id", "variant_id", "material_id");

-- CreateIndex
CREATE UNIQUE INDEX "gemstones_name_key" ON "gemstones"("name");

-- CreateIndex
CREATE INDEX "product_gemstones_product_id_idx" ON "product_gemstones"("product_id");

-- CreateIndex
CREATE INDEX "product_gemstones_gemstone_id_idx" ON "product_gemstones"("gemstone_id");

-- CreateIndex
CREATE UNIQUE INDEX "style_attributes_slug_key" ON "style_attributes"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "style_attributes_group_name_key" ON "style_attributes"("group", "name");

-- CreateIndex
CREATE INDEX "product_style_tags_style_attribute_id_idx" ON "product_style_tags"("style_attribute_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_style_tags_product_id_style_attribute_id_key" ON "product_style_tags"("product_id", "style_attribute_id");

-- CreateIndex
CREATE INDEX "outfit_templates_is_active_occasion_idx" ON "outfit_templates"("is_active", "occasion");

-- CreateIndex
CREATE UNIQUE INDEX "outfit_image_regions_outfit_template_id_region_key_key" ON "outfit_image_regions"("outfit_template_id", "region_key");

-- CreateIndex
CREATE INDEX "jewelry_try_on_assets_product_id_is_active_is_approved_idx" ON "jewelry_try_on_assets"("product_id", "is_active", "is_approved");

-- CreateIndex
CREATE INDEX "jewelry_try_on_assets_variant_id_idx" ON "jewelry_try_on_assets"("variant_id");

-- AddForeignKey
ALTER TABLE "cosmetic_details" ADD CONSTRAINT "cosmetic_details_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_ingredients" ADD CONSTRAINT "product_ingredients_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_ingredients" ADD CONSTRAINT "product_ingredients_ingredient_id_fkey" FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_skin_compatibility" ADD CONSTRAINT "product_skin_compatibility_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_skin_compatibility" ADD CONSTRAINT "product_skin_compatibility_skin_type_id_fkey" FOREIGN KEY ("skin_type_id") REFERENCES "skin_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_concern_compatibility" ADD CONSTRAINT "product_concern_compatibility_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_concern_compatibility" ADD CONSTRAINT "product_concern_compatibility_concern_id_fkey" FOREIGN KEY ("concern_id") REFERENCES "skin_concerns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_contraindications" ADD CONSTRAINT "product_contraindications_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_batches" ADD CONSTRAINT "product_batches_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_profiles" ADD CONSTRAINT "customer_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_skin_profiles" ADD CONSTRAINT "customer_skin_profiles_customer_profile_id_fkey" FOREIGN KEY ("customer_profile_id") REFERENCES "customer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_skin_profiles" ADD CONSTRAINT "customer_skin_profiles_primary_skin_type_id_fkey" FOREIGN KEY ("primary_skin_type_id") REFERENCES "skin_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_skin_concerns" ADD CONSTRAINT "customer_skin_concerns_customer_skin_profile_id_fkey" FOREIGN KEY ("customer_skin_profile_id") REFERENCES "customer_skin_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_skin_concerns" ADD CONSTRAINT "customer_skin_concerns_concern_id_fkey" FOREIGN KEY ("concern_id") REFERENCES "skin_concerns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_style_profiles" ADD CONSTRAINT "customer_style_profiles_customer_profile_id_fkey" FOREIGN KEY ("customer_profile_id") REFERENCES "customer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_measurements" ADD CONSTRAINT "customer_measurements_customer_profile_id_fkey" FOREIGN KEY ("customer_profile_id") REFERENCES "customer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_image_consents" ADD CONSTRAINT "user_image_consents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_uploaded_images" ADD CONSTRAINT "user_uploaded_images_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_uploaded_images" ADD CONSTRAINT "user_uploaded_images_consent_id_fkey" FOREIGN KEY ("consent_id") REFERENCES "user_image_consents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_try_on_sessions" ADD CONSTRAINT "ai_try_on_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_try_on_sessions" ADD CONSTRAINT "ai_try_on_sessions_source_image_id_fkey" FOREIGN KEY ("source_image_id") REFERENCES "user_uploaded_images"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_try_on_session_products" ADD CONSTRAINT "ai_try_on_session_products_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "ai_try_on_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_try_on_session_products" ADD CONSTRAINT "ai_try_on_session_products_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_generated_images" ADD CONSTRAINT "ai_generated_images_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "ai_try_on_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_generated_image_products" ADD CONSTRAINT "ai_generated_image_products_generated_image_id_fkey" FOREIGN KEY ("generated_image_id") REFERENCES "ai_generated_images"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_generated_image_products" ADD CONSTRAINT "ai_generated_image_products_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_saved_looks" ADD CONSTRAINT "user_saved_looks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_saved_looks" ADD CONSTRAINT "user_saved_looks_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "ai_try_on_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_saved_looks" ADD CONSTRAINT "user_saved_looks_generated_image_id_fkey" FOREIGN KEY ("generated_image_id") REFERENCES "ai_generated_images"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_embeddings" ADD CONSTRAINT "product_embeddings_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_recommendation_sessions" ADD CONSTRAINT "ai_recommendation_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_recommendation_results" ADD CONSTRAINT "ai_recommendation_results_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "ai_recommendation_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_recommendation_results" ADD CONSTRAINT "ai_recommendation_results_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_data_versions" ADD CONSTRAINT "product_data_versions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_data_versions" ADD CONSTRAINT "product_data_versions_data_source_id_fkey" FOREIGN KEY ("data_source_id") REFERENCES "data_sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_data_evidence" ADD CONSTRAINT "product_data_evidence_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_data_evidence" ADD CONSTRAINT "product_data_evidence_ingredient_id_fkey" FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_data_evidence" ADD CONSTRAINT "product_data_evidence_data_source_id_fkey" FOREIGN KEY ("data_source_id") REFERENCES "data_sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_data_evidence" ADD CONSTRAINT "product_data_evidence_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "product_data_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_update_jobs" ADD CONSTRAINT "data_update_jobs_data_source_id_fkey" FOREIGN KEY ("data_source_id") REFERENCES "data_sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jewelry_details" ADD CONSTRAINT "jewelry_details_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jewelry_measurements" ADD CONSTRAINT "jewelry_measurements_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jewelry_measurements" ADD CONSTRAINT "jewelry_measurements_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jewelry_measurements" ADD CONSTRAINT "jewelry_measurements_jewelry_detail_id_fkey" FOREIGN KEY ("jewelry_detail_id") REFERENCES "jewelry_details"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jewelry_size_options" ADD CONSTRAINT "jewelry_size_options_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jewelry_size_options" ADD CONSTRAINT "jewelry_size_options_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jewelry_size_options" ADD CONSTRAINT "jewelry_size_options_jewelry_detail_id_fkey" FOREIGN KEY ("jewelry_detail_id") REFERENCES "jewelry_details"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_jewelry_materials" ADD CONSTRAINT "product_jewelry_materials_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_jewelry_materials" ADD CONSTRAINT "product_jewelry_materials_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_jewelry_materials" ADD CONSTRAINT "product_jewelry_materials_jewelry_detail_id_fkey" FOREIGN KEY ("jewelry_detail_id") REFERENCES "jewelry_details"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_jewelry_materials" ADD CONSTRAINT "product_jewelry_materials_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "jewelry_materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_gemstones" ADD CONSTRAINT "product_gemstones_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_gemstones" ADD CONSTRAINT "product_gemstones_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_gemstones" ADD CONSTRAINT "product_gemstones_jewelry_detail_id_fkey" FOREIGN KEY ("jewelry_detail_id") REFERENCES "jewelry_details"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_gemstones" ADD CONSTRAINT "product_gemstones_gemstone_id_fkey" FOREIGN KEY ("gemstone_id") REFERENCES "gemstones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_style_tags" ADD CONSTRAINT "product_style_tags_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_style_tags" ADD CONSTRAINT "product_style_tags_style_attribute_id_fkey" FOREIGN KEY ("style_attribute_id") REFERENCES "style_attributes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outfit_image_regions" ADD CONSTRAINT "outfit_image_regions_outfit_template_id_fkey" FOREIGN KEY ("outfit_template_id") REFERENCES "outfit_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jewelry_try_on_assets" ADD CONSTRAINT "jewelry_try_on_assets_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jewelry_try_on_assets" ADD CONSTRAINT "jewelry_try_on_assets_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Vector similarity index for product semantic retrieval.
CREATE INDEX "product_embeddings_embedding_hnsw_idx"
ON "product_embeddings" USING hnsw (embedding vector_cosine_ops)
WHERE embedding IS NOT NULL;
