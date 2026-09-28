-- SK (2.0) · M3 · S3-B efsane · konsey · oy · hall (2026-09-28)
--
-- 🔒 YALNIZ EKLEME: üç enum + yedi yeni tablo + indeksler. Mevcut hiçbir
--   tabloya kolon eklenmez, hiçbir satır değişmez. Uçlar kapalı doğan
--   `SK_LEGEND_ENABLED` (ve `SK_BOOTSTRAP_ENABLED` şemsiyesi) arkasındadır.
--   Kaynak: `M3-MIMARI-NOTU.md` §3 (S3-B) · §5.8 · §9 D6–D8.
--
-- ⚠ TEK BEKÇİ: kısmi tekil indeks `SkKeeper_one_active` — aynı anda iki
--   ACTIVE bekçi satırını veritabanı keser (devir yarışı).
-- ⚠ ÖNERİ BAŞINA TEK OY: `SkVote_proposalId_userId_key`.
--
-- ⚠ IDEMPOTENT: repo kalıbı (`IF NOT EXISTS` + `duplicate_object`).

DO $$ BEGIN
    CREATE TYPE "SkKeeperDurumu" AS ENUM ('ACTIVE', 'HANDED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkOneriDurumu" AS ENUM ('OPEN', 'SETTLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "SkSezonDurumu" AS ENUM ('LIVE', 'CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "SkKeeper" (
    "id" TEXT NOT NULL,
    "no" INTEGER NOT NULL,
    "userId" TEXT,
    "since" TIMESTAMP(3) NOT NULL,
    "until" TIMESTAMP(3),
    "how" TEXT NOT NULL,
    "palSerial" INTEGER,
    "paidKeyUnits" BIGINT NOT NULL,
    "shieldKeyUnits" BIGINT NOT NULL DEFAULT 0,
    "protectedUntil" TIMESTAMP(3),
    "lastShieldWindow" TIMESTAMP(3),
    "status" "SkKeeperDurumu" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkKeeper_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkCouncilSeat" (
    "id" TEXT NOT NULL,
    "day" TIMESTAMP(3) NOT NULL,
    "seat" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "streak" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkCouncilSeat_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkProposal" (
    "id" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "weekStart" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "appliedBy" TEXT NOT NULL,
    "authoredBy" TEXT NOT NULL DEFAULT 'reader',
    "kararRef" TEXT NOT NULL,
    "status" "SkOneriDurumu" NOT NULL DEFAULT 'OPEN',
    "winnerOptionId" TEXT,
    "tie" BOOLEAN NOT NULL DEFAULT false,
    "totalWeightKeyUnits" BIGINT,
    "voters" INTEGER,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkProposal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkProposalOption" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "by" TEXT,
    "order" INTEGER NOT NULL,
    "weightKeyUnits" BIGINT,
    "voters" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkProposalOption_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkVote" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "optionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "forgeKeyUnits" BIGINT NOT NULL,
    "lockedKeyUnits" BIGINT NOT NULL,
    "weightKeyUnits" BIGINT NOT NULL,
    "lockedUntil" TIMESTAMP(3) NOT NULL,
    "returnedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkVote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkSeason" (
    "id" TEXT NOT NULL,
    "no" INTEGER NOT NULL,
    "from" TIMESTAMP(3) NOT NULL,
    "to" TIMESTAMP(3) NOT NULL,
    "status" "SkSezonDurumu" NOT NULL DEFAULT 'LIVE',
    "closedAt" TIMESTAMP(3),
    "championsNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkSeason_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SkChampion" (
    "id" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "lane" TEXT NOT NULL,
    "userId" TEXT,
    "score" DOUBLE PRECISION NOT NULL,
    "rank" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkChampion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SkKeeper_no_key" ON "SkKeeper"("no");

CREATE INDEX IF NOT EXISTS "SkKeeper_userId_idx" ON "SkKeeper"("userId");

CREATE INDEX IF NOT EXISTS "SkKeeper_status_idx" ON "SkKeeper"("status");

CREATE INDEX IF NOT EXISTS "SkCouncilSeat_userId_day_idx" ON "SkCouncilSeat"("userId", "day");

CREATE UNIQUE INDEX IF NOT EXISTS "SkCouncilSeat_day_seat_key" ON "SkCouncilSeat"("day", "seat");

CREATE UNIQUE INDEX IF NOT EXISTS "SkCouncilSeat_day_userId_key" ON "SkCouncilSeat"("day", "userId");

CREATE INDEX IF NOT EXISTS "SkProposal_status_endsAt_idx" ON "SkProposal"("status", "endsAt");

CREATE UNIQUE INDEX IF NOT EXISTS "SkProposal_weekStart_topic_key" ON "SkProposal"("weekStart", "topic");

CREATE UNIQUE INDEX IF NOT EXISTS "SkProposalOption_proposalId_key_key" ON "SkProposalOption"("proposalId", "key");

CREATE INDEX IF NOT EXISTS "SkVote_optionId_idx" ON "SkVote"("optionId");

CREATE INDEX IF NOT EXISTS "SkVote_lockedUntil_returnedAt_idx" ON "SkVote"("lockedUntil", "returnedAt");

CREATE UNIQUE INDEX IF NOT EXISTS "SkVote_proposalId_userId_key" ON "SkVote"("proposalId", "userId");

CREATE UNIQUE INDEX IF NOT EXISTS "SkSeason_no_key" ON "SkSeason"("no");

CREATE INDEX IF NOT EXISTS "SkSeason_status_to_idx" ON "SkSeason"("status", "to");

CREATE UNIQUE INDEX IF NOT EXISTS "SkChampion_seasonId_lane_rank_key" ON "SkChampion"("seasonId", "lane", "rank");

DO $$ BEGIN
    ALTER TABLE "SkKeeper" ADD CONSTRAINT "SkKeeper_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkCouncilSeat" ADD CONSTRAINT "SkCouncilSeat_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkProposalOption" ADD CONSTRAINT "SkProposalOption_proposalId_fkey"
        FOREIGN KEY ("proposalId") REFERENCES "SkProposal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkVote" ADD CONSTRAINT "SkVote_proposalId_fkey"
        FOREIGN KEY ("proposalId") REFERENCES "SkProposal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkVote" ADD CONSTRAINT "SkVote_optionId_fkey"
        FOREIGN KEY ("optionId") REFERENCES "SkProposalOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkVote" ADD CONSTRAINT "SkVote_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkChampion" ADD CONSTRAINT "SkChampion_seasonId_fkey"
        FOREIGN KEY ("seasonId") REFERENCES "SkSeason"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "SkChampion" ADD CONSTRAINT "SkChampion_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Tek ACTIVE bekçi (Prisma kısmi indeks ifade edemez; `0_baseline`da aynası var).
CREATE UNIQUE INDEX IF NOT EXISTS "SkKeeper_one_active" ON "SkKeeper"("status") WHERE "status" = 'ACTIVE';
