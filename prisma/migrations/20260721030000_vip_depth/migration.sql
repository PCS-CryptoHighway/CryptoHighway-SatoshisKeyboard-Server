-- FAZ-5 VIP Depth — additive; elle yazıldı (shadow-db bozuk). Idempotent.

CREATE TABLE IF NOT EXISTS "VipTierConfig" (
  "id" TEXT NOT NULL,
  "tier" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "minPoints" INTEGER NOT NULL,
  "frameMotif" TEXT,
  "color" TEXT,
  "monthlyStipendGold" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VipTierConfig_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "VipTierConfig_tier_key" ON "VipTierConfig"("tier");

CREATE TABLE IF NOT EXISTS "UserVipStatus" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "lifetimePoints" INTEGER NOT NULL DEFAULT 0,
  "tier" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UserVipStatus_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "UserVipStatus_userId_key" ON "UserVipStatus"("userId");
CREATE INDEX IF NOT EXISTS "UserVipStatus_tier_idx" ON "UserVipStatus"("tier");

CREATE TABLE IF NOT EXISTS "VipPointsLedger" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "points" INTEGER NOT NULL,
  "source" TEXT NOT NULL,
  "refId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VipPointsLedger_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "VipPointsLedger_source_refId_key" ON "VipPointsLedger"("source", "refId");
CREATE INDEX IF NOT EXISTS "VipPointsLedger_userId_createdAt_idx" ON "VipPointsLedger"("userId", "createdAt");

CREATE TABLE IF NOT EXISTS "VipPerkGrantLog" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "perkType" TEXT NOT NULL,
  "periodKey" TEXT NOT NULL,
  "gold" INTEGER NOT NULL DEFAULT 0,
  "mutationId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VipPerkGrantLog_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "VipPerkGrantLog_userId_perkType_periodKey_key" ON "VipPerkGrantLog"("userId", "perkType", "periodKey");
CREATE INDEX IF NOT EXISTS "VipPerkGrantLog_userId_idx" ON "VipPerkGrantLog"("userId");
