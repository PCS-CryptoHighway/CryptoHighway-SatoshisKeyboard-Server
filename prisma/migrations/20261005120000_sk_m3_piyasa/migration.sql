-- SK (2.0) · M3-C · sk-piyasa — manipülasyon + launchpad, gerçek oyuncu piyasası (2026-09-28)
--
-- 🔒 YALNIZ EKLEME: dört enum + sekiz yeni tablo + indeksler. Mevcut hiçbir
--   tabloya kolon eklenmez, hiçbir satır değişmez. Uçlar kapalı doğan
--   `SK_LAUNCH_ENABLED` / `SK_MANIP_ENABLED` (ve `SK_BOOTSTRAP_ENABLED`
--   şemsiyesi) arkasındadır. Kaynak: `M3-MIMARI-NOTU.md` §3 S4-C.
--
-- ⚠ TEKİLLİKLER: `SkTokenLaunch.ticker` (bir ticker bir kez) ·
--   `SkTokenTrade(launchId, seq)` (yeniden oynatma sırası) ·
--   `SkTokenBag(launchId, userId)` · `SkFeeClaim(launchId, day)` (günde bir
--   talep) · `SkManipPosition.openKey` (oyuncu+enstrüman başına tek açık).
--
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`).

DO $$ BEGIN
    CREATE TYPE "SkTokenLaunchDurumu" AS ENUM ('ACTIVE', 'GRADUATED', 'RUGGED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkTokenIslemYonu" AS ENUM ('BUY', 'SELL');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkManipEmirDurumu" AS ENUM ('OPEN', 'FILLED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkManipPozisyonDurumu" AS ENUM ('OPEN', 'CLOSED', 'LIQUIDATED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "SkTokenLaunch" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ticker" TEXT NOT NULL,
    "antiSniper" BOOLEAN NOT NULL DEFAULT false,
    "vestPct" INTEGER NOT NULL DEFAULT 0,
    "devBuyP1x" INTEGER NOT NULL DEFAULT 0,
    "glyph" INTEGER NOT NULL DEFAULT 0,
    "curveQuote" DOUBLE PRECISION NOT NULL,
    "curveTokens" DOUBLE PRECISION NOT NULL,
    "curveRaised" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "curveSold" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "curveScale" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "volumeUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" "SkTokenLaunchDurumu" NOT NULL DEFAULT 'ACTIVE',
    "graduatedAt" TIMESTAMP(3),
    "ruggedAt" TIMESTAMP(3),
    "expiredAt" TIMESTAMP(3),
    "feeBps" INTEGER NOT NULL DEFAULT 100,
    "creatorFeeUnpaidP1x" INTEGER NOT NULL DEFAULT 0,
    "creatorFeeTotalP1x" INTEGER NOT NULL DEFAULT 0,
    "lastSeq" INTEGER NOT NULL DEFAULT 0,
    "lastTradeAt" TIMESTAMP(3) NOT NULL,
    "peakCapUsd" DOUBLE PRECISION NOT NULL,
    "launchedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkTokenLaunch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkTokenTrade" (
    "id" TEXT NOT NULL,
    "launchId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "side" "SkTokenIslemYonu" NOT NULL,
    "kind" TEXT NOT NULL,
    "quoteP1x" INTEGER NOT NULL,
    "tokens" DOUBLE PRECISION NOT NULL,
    "feeP1x" INTEGER NOT NULL DEFAULT 0,
    "priceAfter" DOUBLE PRECISION NOT NULL,
    "dev" BOOLEAN NOT NULL DEFAULT false,
    "refId" TEXT,
    "at" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkTokenTrade_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkTokenBag" (
    "id" TEXT NOT NULL,
    "launchId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "devAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "costBasisP1x" INTEGER NOT NULL DEFAULT 0,
    "realizedP1x" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkTokenBag_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkFeeClaim" (
    "id" TEXT NOT NULL,
    "launchId" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "amountP1x" INTEGER NOT NULL,
    "claimedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkFeeClaim_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkManipOrder" (
    "id" TEXT NOT NULL,
    "instrument" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "side" "SkTokenIslemYonu" NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "size" DOUBLE PRECISION NOT NULL,
    "filled" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reservedP1x" INTEGER NOT NULL DEFAULT 0,
    "costBasisP1x" INTEGER NOT NULL DEFAULT 0,
    "status" "SkManipEmirDurumu" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkManipOrder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkManipPosition" (
    "id" TEXT NOT NULL,
    "instrument" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "marginP1x" INTEGER NOT NULL,
    "leverage" DOUBLE PRECISION NOT NULL,
    "qty" DOUBLE PRECISION NOT NULL,
    "entry" DOUBLE PRECISION NOT NULL,
    "liq" DOUBLE PRECISION NOT NULL,
    "gold" INTEGER NOT NULL,
    "status" "SkManipPozisyonDurumu" NOT NULL DEFAULT 'OPEN',
    "openKey" TEXT,
    "openedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "closePrice" DOUBLE PRECISION,
    "pnlP1x" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkManipPosition_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkManipRealized" (
    "id" TEXT NOT NULL,
    "instrument" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "refId" TEXT,
    "pnlP1x" INTEGER NOT NULL,
    "day" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkManipRealized_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkManipImpact" (
    "id" TEXT NOT NULL,
    "instrument" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "refId" TEXT,
    "sizeUsd" DOUBLE PRECISION NOT NULL,
    "priceBefore" DOUBLE PRECISION NOT NULL,
    "priceAfter" DOUBLE PRECISION NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkManipImpact_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SkTokenLaunch_ticker_key" ON "SkTokenLaunch"("ticker");

CREATE INDEX IF NOT EXISTS "SkTokenLaunch_status_launchedAt_idx" ON "SkTokenLaunch"("status", "launchedAt");

CREATE INDEX IF NOT EXISTS "SkTokenLaunch_creatorId_launchedAt_idx" ON "SkTokenLaunch"("creatorId", "launchedAt");

CREATE INDEX IF NOT EXISTS "SkTokenTrade_launchId_at_idx" ON "SkTokenTrade"("launchId", "at");

CREATE INDEX IF NOT EXISTS "SkTokenTrade_userId_at_idx" ON "SkTokenTrade"("userId", "at");

CREATE UNIQUE INDEX IF NOT EXISTS "SkTokenTrade_launchId_seq_key" ON "SkTokenTrade"("launchId", "seq");

CREATE INDEX IF NOT EXISTS "SkTokenBag_userId_updatedAt_idx" ON "SkTokenBag"("userId", "updatedAt");

CREATE UNIQUE INDEX IF NOT EXISTS "SkTokenBag_launchId_userId_key" ON "SkTokenBag"("launchId", "userId");

CREATE INDEX IF NOT EXISTS "SkFeeClaim_creatorId_claimedAt_idx" ON "SkFeeClaim"("creatorId", "claimedAt");

CREATE UNIQUE INDEX IF NOT EXISTS "SkFeeClaim_launchId_day_key" ON "SkFeeClaim"("launchId", "day");

CREATE INDEX IF NOT EXISTS "SkManipOrder_instrument_status_price_idx" ON "SkManipOrder"("instrument", "status", "price");

CREATE INDEX IF NOT EXISTS "SkManipOrder_userId_createdAt_idx" ON "SkManipOrder"("userId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "SkManipPosition_openKey_key" ON "SkManipPosition"("openKey");

CREATE INDEX IF NOT EXISTS "SkManipPosition_instrument_status_idx" ON "SkManipPosition"("instrument", "status");

CREATE INDEX IF NOT EXISTS "SkManipPosition_userId_status_openedAt_idx" ON "SkManipPosition"("userId", "status", "openedAt");

CREATE INDEX IF NOT EXISTS "SkManipRealized_day_userId_idx" ON "SkManipRealized"("day", "userId");

CREATE INDEX IF NOT EXISTS "SkManipRealized_instrument_at_idx" ON "SkManipRealized"("instrument", "at");

CREATE INDEX IF NOT EXISTS "SkManipImpact_instrument_at_idx" ON "SkManipImpact"("instrument", "at");

CREATE INDEX IF NOT EXISTS "SkManipImpact_instrument_sizeUsd_idx" ON "SkManipImpact"("instrument", "sizeUsd");

DO $$ BEGIN
    ALTER TABLE "SkTokenLaunch" ADD CONSTRAINT "SkTokenLaunch_creatorId_fkey"
        FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkTokenTrade" ADD CONSTRAINT "SkTokenTrade_launchId_fkey"
        FOREIGN KEY ("launchId") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkTokenTrade" ADD CONSTRAINT "SkTokenTrade_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkTokenBag" ADD CONSTRAINT "SkTokenBag_launchId_fkey"
        FOREIGN KEY ("launchId") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkTokenBag" ADD CONSTRAINT "SkTokenBag_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkFeeClaim" ADD CONSTRAINT "SkFeeClaim_launchId_fkey"
        FOREIGN KEY ("launchId") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkFeeClaim" ADD CONSTRAINT "SkFeeClaim_creatorId_fkey"
        FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkManipOrder" ADD CONSTRAINT "SkManipOrder_instrument_fkey"
        FOREIGN KEY ("instrument") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkManipOrder" ADD CONSTRAINT "SkManipOrder_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkManipPosition" ADD CONSTRAINT "SkManipPosition_instrument_fkey"
        FOREIGN KEY ("instrument") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkManipPosition" ADD CONSTRAINT "SkManipPosition_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkManipRealized" ADD CONSTRAINT "SkManipRealized_instrument_fkey"
        FOREIGN KEY ("instrument") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkManipRealized" ADD CONSTRAINT "SkManipRealized_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkManipImpact" ADD CONSTRAINT "SkManipImpact_instrument_fkey"
        FOREIGN KEY ("instrument") REFERENCES "SkTokenLaunch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkManipImpact" ADD CONSTRAINT "SkManipImpact_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
