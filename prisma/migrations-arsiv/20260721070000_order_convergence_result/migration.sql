-- Order Convergence settlement (Faz 3). Additive; idempotent.
CREATE TABLE IF NOT EXISTS "OrderConvergenceResult" (
  "id" TEXT NOT NULL,
  "weekKey" TEXT NOT NULL,
  "winningOrder" TEXT NOT NULL,
  "winningPerCapita" INTEGER NOT NULL DEFAULT 0,
  "memberCount" INTEGER NOT NULL DEFAULT 0,
  "rewardedCount" INTEGER NOT NULL DEFAULT 0,
  "settledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderConvergenceResult_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "OrderConvergenceResult_weekKey_key" ON "OrderConvergenceResult"("weekKey");
