-- Products sold with a thank-you card the customer designs
ALTER TABLE "products" ADD COLUMN "isPersonalizable" BOOLEAN NOT NULL DEFAULT false;

-- The card chosen for an order line
ALTER TABLE "order_items" ADD COLUMN "giftCard" JSONB;

-- Switch it on for the return gifts
UPDATE "products" SET "isPersonalizable" = true WHERE "slug" = 'kidpulse-special-return-gifts';
