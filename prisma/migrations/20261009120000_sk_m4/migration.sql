-- SK (2.0) · M4 · S5-0 sözleşme (dal `sk-m4`, 2026-09-29)
-- M4-MIMARI-NOTU §3.1–3.2: LFK (LASER + LSA) · SK Merge Fall · Arena · BTC Fall v2.
--
-- 🔒 YALNIZ EKLEME: sekiz yeni enum + dokuz yeni tablo + indeksler;
--   `ActiveMission`a iki boş-olabilir sütun (`matchContext`, `matchId`) +
--   bir indeks; `Mergefall`a beş sütun (`rulesVersion` DEFAULT 'UNITY_13',
--   öteki dördü boş-olabilir). Hiçbir sütun, değer, indeks silinmez ya da
--   daraltılmaz; mevcut 1.3 `Mergefall` satırları UNITY_13 olur ve eski
--   uçlarla aynen yaşar. Uçlar kapalı doğan `SK_LFK_ENABLED` ·
--   `SK_MERGE_FALL_ENABLED` · `SK_ARENA_ENABLED` · `SK_BTC_FALL_ENABLED`
--   arkasındadır (S5-a/b/c/d yazar).
--
-- ⚠ Ad: not `20261001…_sk_m4` diyordu; M3 dilimleri 20261001–07 aralığını
--   aldı; sk'nin 20261008 göçleriyle aynı damga çakışmasın diye (M4
--   dalga birleşimi) bu göç 20261009'dur (DURUM'da yazılı).
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`); yeni
--   tablolar `0_baseline` aynasında da yaratılır (`kurulum-tabani` kapısı).


DO $$ BEGIN
    CREATE TYPE "SkMatchContext" AS ENUM ('DUEL', 'ROYALE', 'FOCUS');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkRunStatus" AS ENUM ('OPEN', 'DONE', 'VOID');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkLfkItemMode" AS ENUM ('REFLEX', 'FOCUS', 'BOTH');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkLfkRunMode" AS ENUM ('LASER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkDuelOutcome" AS ENUM ('A', 'B', 'DRAW', 'FORFEIT_A', 'FORFEIT_B');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkDuelStatus" AS ENUM ('LIVE', 'DONE', 'VOID');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkRoyaleStatus" AS ENUM ('LOBBY', 'LIVE', 'DONE', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "MergefallRules" AS ENUM ('UNITY_13', 'SK_2');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "ActiveMission" ADD COLUMN IF NOT EXISTS "matchContext" "SkMatchContext",
ADD COLUMN IF NOT EXISTS "matchId" TEXT;

ALTER TABLE "Mergefall" ADD COLUMN IF NOT EXISTS "eventsJson" JSONB,
ADD COLUMN IF NOT EXISTS "rulesVersion" "MergefallRules" NOT NULL DEFAULT 'UNITY_13',
ADD COLUMN IF NOT EXISTS "seed" TEXT,
ADD COLUMN IF NOT EXISTS "serverScore" INTEGER,
ADD COLUMN IF NOT EXISTS "voidReason" TEXT;

CREATE TABLE IF NOT EXISTS "SkLfkItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "baseId" TEXT NOT NULL,
    "rarity" TEXT NOT NULL,
    "roll" DOUBLE PRECISION NOT NULL,
    "affixId" TEXT NOT NULL,
    "affixRoll" DOUBLE PRECISION NOT NULL,
    "plus" INTEGER NOT NULL DEFAULT 0,
    "mode" "SkLfkItemMode" NOT NULL,
    "equipped" BOOLEAN NOT NULL DEFAULT false,
    "nftItemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkLfkItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkLfkRun" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mode" "SkLfkRunMode" NOT NULL DEFAULT 'LASER',
    "seed" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "hitsJson" JSONB,
    "points" INTEGER,
    "quality" DOUBLE PRECISION,
    "grade" TEXT,
    "gold" INTEGER,
    "dropItemId" TEXT,
    "status" "SkRunStatus" NOT NULL DEFAULT 'OPEN',
    "voidReason" TEXT,

    CONSTRAINT "SkLfkRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkFocusSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "durationS" INTEGER NOT NULL,
    "market" TEXT NOT NULL,
    "bankrollP1x" DECIMAL(36,6) NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "equityEndP1x" DECIMAL(36,6),
    "pnlPct" DECIMAL(12,6),
    "points" INTEGER,
    "grade" TEXT,
    "gold" INTEGER,
    "dropItemId" TEXT,
    "status" "SkRunStatus" NOT NULL DEFAULT 'OPEN',
    "voidReason" TEXT,
    "clientKey" TEXT,

    CONSTRAINT "SkFocusSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkMergeFallGame" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seed" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "movesJson" JSONB,
    "volSamplesJson" JSONB,
    "score" INTEGER,
    "chainMax" INTEGER,
    "tierMax" INTEGER,
    "gold" INTEGER,
    "dropTier" INTEGER,
    "status" "SkRunStatus" NOT NULL DEFAULT 'OPEN',
    "voidReason" TEXT,

    CONSTRAINT "SkMergeFallGame_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkArenaRating" (
    "userId" TEXT NOT NULL,
    "elo" INTEGER NOT NULL DEFAULT 1200,
    "league" TEXT NOT NULL DEFAULT 'copper',
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "draws" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkArenaRating_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE IF NOT EXISTS "SkArenaQueue" (
    "userId" TEXT NOT NULL,
    "durationS" INTEGER NOT NULL,
    "elo" INTEGER NOT NULL,
    "enqueuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkArenaQueue_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE IF NOT EXISTS "SkDuel" (
    "id" TEXT NOT NULL,
    "aUserId" TEXT NOT NULL,
    "bUserId" TEXT NOT NULL,
    "durationS" INTEGER NOT NULL,
    "market" TEXT NOT NULL,
    "bankrollP1x" DECIMAL(36,6) NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "aEquityP1x" DECIMAL(36,6),
    "bEquityP1x" DECIMAL(36,6),
    "outcome" "SkDuelOutcome",
    "eloDeltaA" INTEGER,
    "eloDeltaB" INTEGER,
    "goldA" INTEGER,
    "goldB" INTEGER,
    "pointsA" INTEGER,
    "pointsB" INTEGER,
    "status" "SkDuelStatus" NOT NULL DEFAULT 'LIVE',
    "idempotency" TEXT,
    "voidReason" TEXT,

    CONSTRAINT "SkDuel_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkRoyale" (
    "id" TEXT NOT NULL,
    "slotAt" TIMESTAMP(3) NOT NULL,
    "lobbyOpenAt" TIMESTAMP(3) NOT NULL,
    "market" TEXT NOT NULL,
    "bankrollP1x" DECIMAL(36,6) NOT NULL,
    "status" "SkRoyaleStatus" NOT NULL DEFAULT 'LOBBY',
    "nextOutAt" TIMESTAMP(3),
    "seatCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkRoyale_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkRoyaleSeat" (
    "royaleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "equityP1x" DECIMAL(36,6),
    "outAt" TIMESTAMP(3),
    "place" INTEGER,
    "gold" INTEGER,
    "points" INTEGER,
    "cosmeticRarity" TEXT,
    "refunded" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "SkRoyaleSeat_pkey" PRIMARY KEY ("royaleId","userId")
);

CREATE INDEX IF NOT EXISTS "SkLfkItem_userId_equipped_idx" ON "SkLfkItem"("userId", "equipped");

CREATE INDEX IF NOT EXISTS "SkLfkRun_userId_status_idx" ON "SkLfkRun"("userId", "status");

CREATE INDEX IF NOT EXISTS "SkLfkRun_status_finishedAt_idx" ON "SkLfkRun"("status", "finishedAt");

CREATE INDEX IF NOT EXISTS "SkFocusSession_userId_status_idx" ON "SkFocusSession"("userId", "status");

CREATE INDEX IF NOT EXISTS "SkFocusSession_status_endsAt_idx" ON "SkFocusSession"("status", "endsAt");

CREATE UNIQUE INDEX IF NOT EXISTS "SkFocusSession_userId_clientKey_key" ON "SkFocusSession"("userId", "clientKey");

CREATE INDEX IF NOT EXISTS "SkMergeFallGame_userId_status_idx" ON "SkMergeFallGame"("userId", "status");

CREATE INDEX IF NOT EXISTS "SkMergeFallGame_status_finishedAt_idx" ON "SkMergeFallGame"("status", "finishedAt");

CREATE INDEX IF NOT EXISTS "SkArenaRating_elo_idx" ON "SkArenaRating"("elo");

CREATE INDEX IF NOT EXISTS "SkArenaQueue_durationS_enqueuedAt_idx" ON "SkArenaQueue"("durationS", "enqueuedAt");

CREATE UNIQUE INDEX IF NOT EXISTS "SkDuel_idempotency_key" ON "SkDuel"("idempotency");

CREATE INDEX IF NOT EXISTS "SkDuel_status_endsAt_idx" ON "SkDuel"("status", "endsAt");

CREATE INDEX IF NOT EXISTS "SkDuel_aUserId_startedAt_idx" ON "SkDuel"("aUserId", "startedAt");

CREATE INDEX IF NOT EXISTS "SkDuel_bUserId_startedAt_idx" ON "SkDuel"("bUserId", "startedAt");

CREATE UNIQUE INDEX IF NOT EXISTS "SkRoyale_slotAt_key" ON "SkRoyale"("slotAt");

CREATE INDEX IF NOT EXISTS "SkRoyale_status_slotAt_idx" ON "SkRoyale"("status", "slotAt");

CREATE INDEX IF NOT EXISTS "SkRoyaleSeat_userId_joinedAt_idx" ON "SkRoyaleSeat"("userId", "joinedAt");

CREATE INDEX IF NOT EXISTS "ActiveMission_matchId_status_idx" ON "ActiveMission"("matchId", "status");

DO $$ BEGIN
    ALTER TABLE "SkLfkItem" ADD CONSTRAINT "SkLfkItem_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkLfkRun" ADD CONSTRAINT "SkLfkRun_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkFocusSession" ADD CONSTRAINT "SkFocusSession_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkMergeFallGame" ADD CONSTRAINT "SkMergeFallGame_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkArenaRating" ADD CONSTRAINT "SkArenaRating_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkArenaQueue" ADD CONSTRAINT "SkArenaQueue_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkDuel" ADD CONSTRAINT "SkDuel_aUserId_fkey"
        FOREIGN KEY ("aUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkDuel" ADD CONSTRAINT "SkDuel_bUserId_fkey"
        FOREIGN KEY ("bUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkRoyaleSeat" ADD CONSTRAINT "SkRoyaleSeat_royaleId_fkey"
        FOREIGN KEY ("royaleId") REFERENCES "SkRoyale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkRoyaleSeat" ADD CONSTRAINT "SkRoyaleSeat_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
