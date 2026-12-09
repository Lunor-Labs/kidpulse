-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "stockReturnedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "stageStockTaken" JSONB;
