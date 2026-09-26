-- SK (2.0) · M1-C · uyanışın arcade turu (2026-09-26)
--
-- 🔒 YALNIZ EKLEME: bir enum + iki yeni tablo + indeksler. Mevcut hiçbir
--   tabloya kolon eklenmez, hiçbir satır değişmez. Uçlar kapalı doğan
--   `SK_ARCADE_ENABLED` (ve `SK_ONBOARDING_ENABLED` şemsiyesi) arkasındadır.
--
-- ⚠ TURDA TEK GİRİŞ: tekil indeks `SkArcadeEntry_roundId_userId_key`
--   (yarışı veritabanı keser → 409 ALREADY_IN).
--
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`).

DO $$ BEGIN
    CREATE TYPE "SkArcadeTurDurumu" AS ENUM ('OPEN', 'LOCKED', 'SETTLED', 'VOID');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "SkArcadeRound" (
    "id" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "roundMs" INTEGER NOT NULL,
    "openAt" TIMESTAMP(3) NOT NULL,
    "lockAt" TIMESTAMP(3) NOT NULL,
    "closeAt" TIMESTAMP(3) NOT NULL,
    "status" "SkArcadeTurDurumu" NOT NULL DEFAULT 'OPEN',
    "lockPrice" DOUBLE PRECISION,
    "closePrice" DOUBLE PRECISION,
    "poolUp" DOUBLE PRECISION,
    "poolDown" DOUBLE PRECISION,
    "lockedAt" TIMESTAMP(3),
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkArcadeRound_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SkArcadeRound_status_lockAt_idx" ON "SkArcadeRound"("status", "lockAt");
CREATE INDEX IF NOT EXISTS "SkArcadeRound_status_closeAt_idx" ON "SkArcadeRound"("status", "closeAt");

CREATE TABLE IF NOT EXISTS "SkArcadeEntry" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "stake" DOUBLE PRECISION NOT NULL,
    "entryGold" INTEGER NOT NULL,
    "multiple" DOUBLE PRECISION,
    "outcome" TEXT,
    "winningSide" TEXT,
    "payout" DOUBLE PRECISION,
    "profit" DOUBLE PRECISION,
    "jackpot" BOOLEAN,
    "streakDays" INTEGER,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkArcadeEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SkArcadeEntry_roundId_userId_key" ON "SkArcadeEntry"("roundId", "userId");
CREATE INDEX IF NOT EXISTS "SkArcadeEntry_userId_createdAt_idx" ON "SkArcadeEntry"("userId", "createdAt");

DO $$ BEGIN
    ALTER TABLE "SkArcadeEntry" ADD CONSTRAINT "SkArcadeEntry_roundId_fkey"
        FOREIGN KEY ("roundId") REFERENCES "SkArcadeRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkArcadeEntry" ADD CONSTRAINT "SkArcadeEntry_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
