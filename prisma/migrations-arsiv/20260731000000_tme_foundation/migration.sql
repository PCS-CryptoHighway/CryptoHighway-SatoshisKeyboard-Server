-- TRUE MIND (TME) FAZ 1a-i — şema temeli. Additive; elle yazıldı
-- (shadow-db bozuk: `prisma migrate dev --create-only` P3006 veriyor —
-- 20260425000000_add_chain_count temiz replay edilmiyor). Idempotent.
--
-- Canlı davranış değişimi SIFIR: hiçbir çağrı noktası bu tablolara yazmaz
-- (kablo FAZ 1a-ii). TME_ENABLED kapalıyken servis hiçbir satır yaratmaz.

CREATE TABLE IF NOT EXISTS "TmeState" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "streakDays" INTEGER NOT NULL DEFAULT 1,
  "willDays" INTEGER NOT NULL DEFAULT 1,
  "sessionTarget" INTEGER NOT NULL DEFAULT 1,
  "extraTarget" INTEGER NOT NULL DEFAULT 1,
  "crestRun" INTEGER NOT NULL DEFAULT 0,
  "crestLifetime" INTEGER NOT NULL DEFAULT 0,
  "debt" INTEGER NOT NULL DEFAULT 0,
  "mindScore" INTEGER NOT NULL DEFAULT 1,
  "league" INTEGER NOT NULL DEFAULT 1,
  "peakLeague" INTEGER NOT NULL DEFAULT 1,
  "leagueSlipping" BOOLEAN NOT NULL DEFAULT false,
  "dayAnchorHourUtc" INTEGER,
  "currentDayKeyUtc" TIMESTAMP(3),
  "nextRollAt" TIMESTAMP(3),
  "lastRollDayUtc" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TmeState_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "TmeState_userId_key" ON "TmeState"("userId");
CREATE INDEX IF NOT EXISTS "TmeState_mindScore_userId_idx" ON "TmeState"("mindScore", "userId");
CREATE INDEX IF NOT EXISTS "TmeState_league_mindScore_idx" ON "TmeState"("league", "mindScore");
CREATE INDEX IF NOT EXISTS "TmeState_nextRollAt_idx" ON "TmeState"("nextRollAt");

CREATE TABLE IF NOT EXISTS "TmeDay" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "dayKeyUtc" TIMESTAMP(3) NOT NULL,
  "planVolume" INTEGER NOT NULL,
  "sessionsToday" INTEGER NOT NULL,
  "sessionTargetSnap" INTEGER NOT NULL,
  "extraTargetSnap" INTEGER NOT NULL,
  "movements" INTEGER NOT NULL DEFAULT 0,
  "extras" INTEGER NOT NULL DEFAULT 0,
  "sittingStartedAt" TIMESTAMP(3),
  "sittingVolume" INTEGER NOT NULL DEFAULT 0,
  "sittingSteps" INTEGER NOT NULL DEFAULT 0,
  "sittingReached" BOOLEAN NOT NULL DEFAULT false,
  "sittingQualified" BOOLEAN NOT NULL DEFAULT false,
  "sittingsReached" INTEGER NOT NULL DEFAULT 0,
  "sittingsQualified" INTEGER NOT NULL DEFAULT 0,
  "crestDay" INTEGER NOT NULL DEFAULT 0,
  "crestVolumeDay" INTEGER NOT NULL DEFAULT 0,
  "gathered" BOOLEAN NOT NULL DEFAULT false,
  "gatheredHeld" BOOLEAN NOT NULL DEFAULT false,
  "planMet" BOOLEAN NOT NULL DEFAULT false,
  "debtWritten" INTEGER NOT NULL DEFAULT 0,
  "debtPaid" INTEGER NOT NULL DEFAULT 0,
  "lastMovementAt" TIMESTAMP(3),
  "closedAt" TIMESTAMP(3),
  CONSTRAINT "TmeDay_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "TmeDay_userId_dayKeyUtc_key" ON "TmeDay"("userId", "dayKeyUtc");
CREATE INDEX IF NOT EXISTS "TmeDay_userId_dayKeyUtc_idx" ON "TmeDay"("userId", "dayKeyUtc" DESC);

CREATE TABLE IF NOT EXISTS "TmeSealGrant" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "sealCode" TEXT NOT NULL,
  "dayKeyUtc" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TmeSealGrant_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "TmeSealGrant_userId_sealCode_key" ON "TmeSealGrant"("userId", "sealCode");
CREATE INDEX IF NOT EXISTS "TmeSealGrant_userId_createdAt_idx" ON "TmeSealGrant"("userId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TmeState_userId_fkey') THEN
    ALTER TABLE "TmeState" ADD CONSTRAINT "TmeState_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TmeDay_userId_fkey') THEN
    ALTER TABLE "TmeDay" ADD CONSTRAINT "TmeDay_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TmeSealGrant_userId_fkey') THEN
    ALTER TABLE "TmeSealGrant" ADD CONSTRAINT "TmeSealGrant_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
