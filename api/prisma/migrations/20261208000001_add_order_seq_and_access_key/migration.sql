-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "accessKey" TEXT,
ADD COLUMN     "orderSeq" SERIAL NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "orders_orderSeq_key" ON "orders"("orderSeq");

-- CreateIndex
CREATE UNIQUE INDEX "orders_accessKey_key" ON "orders"("accessKey");

-- Existing orders were just given orderSeq 1..N but keep their original
-- random order numbers. Start the counter so the next order is KP-10001
-- (or one past the highest value, if that is already higher).
SELECT setval(
  pg_get_serial_sequence('"orders"', 'orderSeq'),
  GREATEST(10000, (SELECT COALESCE(MAX("orderSeq"), 0) FROM "orders"))
);
