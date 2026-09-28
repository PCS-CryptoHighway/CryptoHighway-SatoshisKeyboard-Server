-- SK (2.0) · M3-S4-B · events parimutuel (2026-09-28)
--
-- 🔒 YALNIZ EKLEME: bir enum + iki yeni tablo + indeksler. Mevcut hiçbir
--   tabloya kolon eklenmez, hiçbir satır değişmez. Uçlar kapalı doğan
--   `SK_EVENTS_ENABLED` (ve `SK_BOOTSTRAP_ENABLED` şemsiyesi) arkasındadır.
--
-- ⚠ TARAF BAŞINA TEK SATIR: tekil indeks
--   `SkEventPosition_marketId_userId_side_key` — aynı tarafa ikinci alım
--   satıra eklenir, yarışı veritabanı keser.
--
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`).
--   Zaman damgası `2026100<dilim sırası>` (M3-MIMARI-NOTU §8: A → B →
--   arcade → EVENTS (4) → piyasa → akış → büyüme).

DO $$ BEGIN
    CREATE TYPE "SkEventDurumu" AS ENUM ('OPEN', 'LOCKED', 'RESOLVED', 'VOID');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "SkEventMarket" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "pair" TEXT NOT NULL,
    "line" DOUBLE PRECISION NOT NULL,
    "listPrice" DOUBLE PRECISION NOT NULL,
    "listPriceAt" TIMESTAMP(3) NOT NULL,
    "openAt" TIMESTAMP(3) NOT NULL,
    "lockAt" TIMESTAMP(3) NOT NULL,
    "resolvesAt" TIMESTAMP(3) NOT NULL,
    "status" "SkEventDurumu" NOT NULL DEFAULT 'OPEN',
    "resolvePrice" DOUBLE PRECISION,
    "resolvePriceAt" TIMESTAMP(3),
    "outcome" TEXT,
    "poolYes" INTEGER NOT NULL DEFAULT 0,
    "poolNo" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL DEFAULT 'system',
    "sourceCodes" TEXT[],
    "lockedAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkEventMarket_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SkEventMarket_status_resolvesAt_idx" ON "SkEventMarket"("status", "resolvesAt");
CREATE INDEX IF NOT EXISTS "SkEventMarket_status_lockAt_idx" ON "SkEventMarket"("status", "lockAt");
CREATE INDEX IF NOT EXISTS "SkEventMarket_resolvedAt_idx" ON "SkEventMarket"("resolvedAt");

CREATE TABLE IF NOT EXISTS "SkEventPosition" (
    "id" TEXT NOT NULL,
    "marketId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "stake" INTEGER NOT NULL,
    "buys" INTEGER NOT NULL DEFAULT 1,
    "multiple" DOUBLE PRECISION,
    "outcome" TEXT,
    "payout" INTEGER,
    "profit" INTEGER,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkEventPosition_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SkEventPosition_marketId_userId_side_key" ON "SkEventPosition"("marketId", "userId", "side");
CREATE INDEX IF NOT EXISTS "SkEventPosition_userId_createdAt_idx" ON "SkEventPosition"("userId", "createdAt");

DO $$ BEGIN
    ALTER TABLE "SkEventPosition" ADD CONSTRAINT "SkEventPosition_marketId_fkey"
        FOREIGN KEY ("marketId") REFERENCES "SkEventMarket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkEventPosition" ADD CONSTRAINT "SkEventPosition_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
