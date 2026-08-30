-- Faz A (FightArena v2 "DŌJŌ") — additive; elle yazıldı (shadow-db bozuk).

CREATE TABLE "FightArenaRun" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kataId" TEXT NOT NULL,
    "chartVersion" INTEGER NOT NULL,
    "dayKeyUtc" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "tapeJson" JSONB,
    "score" INTEGER NOT NULL DEFAULT 0,
    "scorePercent" INTEGER NOT NULL DEFAULT 0,
    "band" TEXT,
    "perfects" INTEGER NOT NULL DEFAULT 0,
    "hits" INTEGER NOT NULL DEFAULT 0,
    "misses" INTEGER NOT NULL DEFAULT 0,
    "rewardGold" INTEGER NOT NULL DEFAULT 0,
    "rewardSlot" INTEGER,
    "mutationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    CONSTRAINT "FightArenaRun_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "FightArenaRun_userId_dayKeyUtc_idx" ON "FightArenaRun"("userId", "dayKeyUtc");
CREATE INDEX "FightArenaRun_userId_kataId_idx" ON "FightArenaRun"("userId", "kataId");

CREATE TABLE "FightKataProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kataId" TEXT NOT NULL,
    "bestScore" INTEGER NOT NULL DEFAULT 0,
    "bestBand" TEXT,
    "bestTapeJson" JSONB,
    "clears" INTEGER NOT NULL DEFAULT 0,
    "firstClearAt" TIMESTAMP(3),
    "playCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FightKataProgress_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FightKataProgress_userId_kataId_key" ON "FightKataProgress"("userId", "kataId");
CREATE INDEX "FightKataProgress_userId_idx" ON "FightKataProgress"("userId");
