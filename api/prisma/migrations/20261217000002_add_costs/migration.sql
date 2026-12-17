-- Product, option and pack costs
ALTER TABLE "products" ADD COLUMN "costPrice" DECIMAL(10,2);
ALTER TABLE "product_variants" ADD COLUMN "costPrice" DECIMAL(10,2);
ALTER TABLE "variant_stage_options" ADD COLUMN "costPrice" DECIMAL(10,2);

-- Costs copied onto orders
ALTER TABLE "orders" ADD COLUMN "costsRecordedAt" TIMESTAMP(3),
ADD COLUMN "packagingCost" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "courierCost" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "courierCostActual" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "paymentFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "paymentFeeActual" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "order_items" ADD COLUMN "unitCost" DECIMAL(10,2),
ADD COLUMN "addOnCost" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- Cost settings
ALTER TABLE "admin_settings" ADD COLUMN "payhereFeePercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN "codFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "courierCost" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "packagingCost" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "giftCardCost" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- History of cost changes
CREATE TABLE "cost_changes" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "parentId" TEXT,
    "field" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "oldValue" TEXT,
    "newValue" TEXT,
    "actorId" TEXT,
    "actorEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cost_changes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "cost_changes_entityType_parentId_idx" ON "cost_changes"("entityType", "parentId");
CREATE INDEX "cost_changes_createdAt_idx" ON "cost_changes"("createdAt");

-- Running expenses
CREATE TABLE "expenses" (
    "id" TEXT NOT NULL,
    "spentOn" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "createdById" TEXT,
    "createdBy" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "expenses_spentOn_idx" ON "expenses"("spentOn");
CREATE INDEX "expenses_deletedAt_idx" ON "expenses"("deletedAt");
