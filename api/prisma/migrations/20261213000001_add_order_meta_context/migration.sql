-- Browser details kept for Meta Conversions API purchase events.
ALTER TABLE "orders" ADD COLUMN "metaContext" JSONB;
