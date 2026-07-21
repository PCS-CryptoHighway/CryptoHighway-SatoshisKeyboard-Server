-- Order Crest (kazanılan zafer onuru). Additive; idempotent.
CREATE TABLE IF NOT EXISTS "UserOrderCrest" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "weekKey" TEXT NOT NULL,
  "order" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserOrderCrest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "UserOrderCrest_userId_weekKey_key" ON "UserOrderCrest"("userId", "weekKey");
CREATE INDEX IF NOT EXISTS "UserOrderCrest_userId_idx" ON "UserOrderCrest"("userId");
