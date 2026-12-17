-- Packaging cost per product, option and pack, copied onto order items
ALTER TABLE "products" ADD COLUMN "packagingCost" DECIMAL(10,2);
ALTER TABLE "product_variants" ADD COLUMN "packagingCost" DECIMAL(10,2);
ALTER TABLE "variant_stage_options" ADD COLUMN "packagingCost" DECIMAL(10,2);
ALTER TABLE "order_items" ADD COLUMN "unitPackaging" DECIMAL(10,2) NOT NULL DEFAULT 0;
