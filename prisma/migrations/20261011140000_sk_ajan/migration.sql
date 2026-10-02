-- SK (2.0) · S6 · sk-ajan (dal `sk-ajan`, 2026-10-01)
-- SK·AI izleme/koşul uyarıları + üç an bildirimi (plan arşivi :236 `sk-ajan`,
-- :244 Server S6 "ajan uyarıları"; M1D-MIMARI-NOTU §2.10).
--
-- 🔒 YALNIZ EKLEME: üç enum + beş yeni tablo + indeksler + User FK'leri.
--   Mevcut hiçbir tabloya kolon eklenmez, hiçbir satır değişmez. Uçlar kapalı
--   doğan `SK_AJAN_ENABLED` arkasındadır; worker bayrak kapalıyken yazmaz.
-- ⚠ OLAY BAŞINA TEK MESAJ: tekil `SkAgentMessage_userId_eventKey_key` — aynı
--   olay (likidasyon yakın · kesim · düşüş · koşul · hızlı hareket) iki kez
--   yazılamaz; push yalnız İLK yazmada kuyruğa girer.
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`).

DO $$ BEGIN
    CREATE TYPE "SkAjanKosulYonu" AS ENUM ('ABOVE', 'BELOW');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkAjanKosulDurumu" AS ENUM ('PENDING', 'FIRED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkAjanMesajTuru" AS ENUM ('WATCH_MOVE', 'CONDITION_HIT', 'LIQUIDATION_CLOSE', 'CUTOFF_REWARD', 'CUTOFF_NONE', 'RANK_DROPPED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "SkAgentWatch" (
    "userId" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkAgentWatch_pkey" PRIMARY KEY ("userId","market")
);

CREATE TABLE IF NOT EXISTS "SkAgentCondition" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "op" "SkAjanKosulYonu" NOT NULL,
    "price" DECIMAL(36,8) NOT NULL,
    "thenSide" TEXT,
    "status" "SkAjanKosulDurumu" NOT NULL DEFAULT 'PENDING',
    "firedAt" TIMESTAMP(3),
    "firedPrice" DECIMAL(36,8),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkAgentCondition_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkAgentMessage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "SkAjanMesajTuru" NOT NULL,
    "eventKey" TEXT NOT NULL,
    "notice" BOOLEAN NOT NULL DEFAULT false,
    "data" JSONB NOT NULL,
    "pushedAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkAgentMessage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkAgentRank" (
    "userId" TEXT NOT NULL,
    "lane" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "rank" INTEGER NOT NULL,
    "inTop" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkAgentRank_pkey" PRIMARY KEY ("userId","lane","windowStart")
);

CREATE TABLE IF NOT EXISTS "SkAgentPreference" (
    "userId" TEXT NOT NULL,
    "notifyOptIn" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkAgentPreference_pkey" PRIMARY KEY ("userId")
);

CREATE INDEX IF NOT EXISTS "SkAgentWatch_market_idx" ON "SkAgentWatch"("market");
CREATE INDEX IF NOT EXISTS "SkAgentCondition_status_market_idx" ON "SkAgentCondition"("status", "market");
CREATE INDEX IF NOT EXISTS "SkAgentCondition_userId_status_idx" ON "SkAgentCondition"("userId", "status");
CREATE INDEX IF NOT EXISTS "SkAgentMessage_userId_createdAt_idx" ON "SkAgentMessage"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "SkAgentMessage_userId_notice_createdAt_idx" ON "SkAgentMessage"("userId", "notice", "createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "SkAgentMessage_userId_eventKey_key" ON "SkAgentMessage"("userId", "eventKey");
CREATE INDEX IF NOT EXISTS "SkAgentRank_lane_windowStart_idx" ON "SkAgentRank"("lane", "windowStart");

DO $$ BEGIN
    ALTER TABLE "SkAgentWatch" ADD CONSTRAINT "SkAgentWatch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkAgentCondition" ADD CONSTRAINT "SkAgentCondition_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkAgentMessage" ADD CONSTRAINT "SkAgentMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkAgentRank" ADD CONSTRAINT "SkAgentRank_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkAgentPreference" ADD CONSTRAINT "SkAgentPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
