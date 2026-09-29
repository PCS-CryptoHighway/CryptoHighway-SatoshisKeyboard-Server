-- SK (2.0) · M3-A · S3-A kesim + kulvarlar + board'lar (2026-09-28)
-- Mimari: `M3-MIMARI-NOTU.md` §3 (S3-A satırları + façade satırı; M2 §8.3a KARAR:
-- KEYS façade sütunu M3'ün, H2O façade sütunu DOĞMAZ — H2O `Item 'H2O'` yığını).
--
-- 🔒 YALNIZ EKLEME: iki yeni tablo (`SkLaneEntry`, `SkCutoff`) + iki sütun
--   (`EconomyMutation.deltaKeyUnits`, `SkWallet.keyUnits`, ikisi de DEFAULT 0).
--   Hiçbir sütun, değer, indeks silinmez ya da daraltılmaz; mevcut satır
--   değişmez. Uçlar kapalı doğan `SK_CUTOFF_ENABLED` arkasındadır.
--
-- ⚠ PENCEREDE TEK KAYIT: `SkCutoff_userId_windowStart_key` tekil indeksi +
--   façade anahtarı `sk-cutoff:<uid>:<windowStart>` — aynı pencere iki kez ÖDENMEZ.
--   Pencere iddiası `LeaderboardRewardDistribution('sk-cutoff', DAILY, windowStart)`
--   tekilliğiyle (mevcut tablo, yeni satır türü; şema değişmez).
--
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS`).

ALTER TABLE "EconomyMutation" ADD COLUMN IF NOT EXISTS "deltaKeyUnits" BIGINT NOT NULL DEFAULT 0;

ALTER TABLE "SkWallet" ADD COLUMN IF NOT EXISTS "keyUnits" BIGINT NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "SkLaneEntry" (
    "id" TEXT NOT NULL,
    "lane" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "rank" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "frozenAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkLaneEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SkLaneEntry_lane_windowStart_userId_key" ON "SkLaneEntry"("lane", "windowStart", "userId");
CREATE INDEX IF NOT EXISTS "SkLaneEntry_lane_windowStart_rank_idx" ON "SkLaneEntry"("lane", "windowStart", "rank");
CREATE INDEX IF NOT EXISTS "SkLaneEntry_userId_windowStart_idx" ON "SkLaneEntry"("userId", "windowStart");

CREATE TABLE IF NOT EXISTS "SkCutoff" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "cutoffAt" TIMESTAMP(3) NOT NULL,
    "scheduled" BOOLEAN NOT NULL DEFAULT true,
    "lines" JSONB NOT NULL,
    "grossKey" BIGINT NOT NULL DEFAULT 0,
    "rentKey" BIGINT NOT NULL DEFAULT 0,
    "shieldKey" BIGINT NOT NULL DEFAULT 0,
    "totalKey" BIGINT NOT NULL DEFAULT 0,
    "h2oCenti" INTEGER NOT NULL DEFAULT 0,
    "goldQty" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "goldPaid" INTEGER NOT NULL DEFAULT 0,
    "solUsd" DOUBLE PRECISION,
    "summary" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "signature" TEXT,
    "signatureKeyId" TEXT,
    "signatureVersion" TEXT,
    "mutationId" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkCutoff_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SkCutoff_userId_windowStart_key" ON "SkCutoff"("userId", "windowStart");
CREATE INDEX IF NOT EXISTS "SkCutoff_windowStart_idx" ON "SkCutoff"("windowStart");
CREATE INDEX IF NOT EXISTS "SkCutoff_userId_createdAt_idx" ON "SkCutoff"("userId", "createdAt");

DO $$ BEGIN
    ALTER TABLE "SkLaneEntry" ADD CONSTRAINT "SkLaneEntry_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkCutoff" ADD CONSTRAINT "SkCutoff_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
