-- Community: Doctrine Orders katkı tablosu. Additive; idempotent.
-- NOT: "order" SQL reserved keyword → her yerde tırnaklı.
CREATE TABLE IF NOT EXISTS "OrderContribution" (
  "id" TEXT NOT NULL,
  "order" TEXT NOT NULL,
  "weekKey" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "points" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OrderContribution_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "OrderContribution_order_weekKey_userId_key" ON "OrderContribution"("order", "weekKey", "userId");
CREATE INDEX IF NOT EXISTS "OrderContribution_order_weekKey_idx" ON "OrderContribution"("order", "weekKey");
CREATE INDEX IF NOT EXISTS "OrderContribution_weekKey_userId_idx" ON "OrderContribution"("weekKey", "userId");
