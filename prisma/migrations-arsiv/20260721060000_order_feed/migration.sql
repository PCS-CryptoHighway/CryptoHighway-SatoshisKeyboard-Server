-- Order Feed (Faz 2) — sosyal-kanıt akışı. Additive; idempotent.
CREATE TABLE IF NOT EXISTS "OrderFeedEvent" (
  "id" TEXT NOT NULL,
  "order" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "username" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderFeedEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "OrderFeedEvent_order_createdAt_idx" ON "OrderFeedEvent"("order", "createdAt");
