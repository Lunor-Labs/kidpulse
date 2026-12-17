-- Where an order came from. Orders placed before this are all from the website.
ALTER TABLE "orders" ADD COLUMN "channel" TEXT NOT NULL DEFAULT 'WEBSITE';

CREATE INDEX "orders_channel_idx" ON "orders"("channel");
