-- FAZ-3 Season Engine (Highway Pass) — additive; elle yazıldı (shadow-db bozuk).
-- Idempotent: IF NOT EXISTS + FK duplicate-object guard → yeniden çalıştırılabilir.

CREATE TABLE IF NOT EXISTS "SeasonDefinition" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
  "active" BOOLEAN NOT NULL DEFAULT false,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "xpPerTier" INTEGER NOT NULL DEFAULT 1000,
  "maxTier" INTEGER NOT NULL DEFAULT 50,
  "premiumPackKey" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SeasonDefinition_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SeasonDefinition_code_key" ON "SeasonDefinition"("code");
CREATE INDEX IF NOT EXISTS "SeasonDefinition_status_active_idx" ON "SeasonDefinition"("status", "active");

CREATE TABLE IF NOT EXISTS "SeasonRewardTier" (
  "id" TEXT NOT NULL,
  "seasonId" TEXT NOT NULL,
  "tier" INTEGER NOT NULL,
  "track" TEXT NOT NULL,
  "deltaGold" INTEGER NOT NULL DEFAULT 0,
  "itemsJson" JSONB,
  "label" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SeasonRewardTier_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SeasonRewardTier_seasonId_tier_track_key" ON "SeasonRewardTier"("seasonId", "tier", "track");
CREATE INDEX IF NOT EXISTS "SeasonRewardTier_seasonId_idx" ON "SeasonRewardTier"("seasonId");

CREATE TABLE IF NOT EXISTS "UserSeasonProgress" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "seasonId" TEXT NOT NULL,
  "xp" INTEGER NOT NULL DEFAULT 0,
  "premium" BOOLEAN NOT NULL DEFAULT false,
  "premiumTxId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UserSeasonProgress_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "UserSeasonProgress_userId_seasonId_key" ON "UserSeasonProgress"("userId", "seasonId");
CREATE INDEX IF NOT EXISTS "UserSeasonProgress_seasonId_idx" ON "UserSeasonProgress"("seasonId");

CREATE TABLE IF NOT EXISTS "UserSeasonRewardClaim" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "seasonId" TEXT NOT NULL,
  "tier" INTEGER NOT NULL,
  "track" TEXT NOT NULL,
  "mutationId" TEXT,
  "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserSeasonRewardClaim_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "UserSeasonRewardClaim_userId_seasonId_tier_track_key" ON "UserSeasonRewardClaim"("userId", "seasonId", "tier", "track");
CREATE INDEX IF NOT EXISTS "UserSeasonRewardClaim_userId_seasonId_idx" ON "UserSeasonRewardClaim"("userId", "seasonId");

CREATE TABLE IF NOT EXISTS "SeasonXpEvent" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "seasonId" TEXT NOT NULL,
  "metric" TEXT NOT NULL,
  "xp" INTEGER NOT NULL,
  "dayKeyUtc" TIMESTAMP(3) NOT NULL,
  "dedupeKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SeasonXpEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SeasonXpEvent_dedupeKey_key" ON "SeasonXpEvent"("dedupeKey");
CREATE INDEX IF NOT EXISTS "SeasonXpEvent_userId_seasonId_dayKeyUtc_idx" ON "SeasonXpEvent"("userId", "seasonId", "dayKeyUtc");
CREATE INDEX IF NOT EXISTS "SeasonXpEvent_userId_dayKeyUtc_metric_idx" ON "SeasonXpEvent"("userId", "dayKeyUtc", "metric");

-- Foreign keys (duplicate-object guard → idempotent)
DO $$ BEGIN
  ALTER TABLE "SeasonRewardTier"
    ADD CONSTRAINT "SeasonRewardTier_seasonId_fkey"
    FOREIGN KEY ("seasonId") REFERENCES "SeasonDefinition"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "UserSeasonRewardClaim"
    ADD CONSTRAINT "UserSeasonRewardClaim_userId_seasonId_fkey"
    FOREIGN KEY ("userId", "seasonId") REFERENCES "UserSeasonProgress"("userId", "seasonId")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
