-- Remove the unused generic product option system. Variant values remain
-- represented by ProductVariant fields such as color, size, weight and volume.
DROP TABLE IF EXISTS "variant_option_values";
DROP TABLE IF EXISTS "product_option_values";
DROP TABLE IF EXISTS "product_options";
