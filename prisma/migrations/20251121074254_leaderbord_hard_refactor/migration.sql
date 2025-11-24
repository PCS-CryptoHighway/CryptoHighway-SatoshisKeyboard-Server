/*
  Warnings:

  - You are about to drop the `LeaderboardConfig` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `LeaderboardScore` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "LeaderboardPeriodType" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'ALL_TIME');

-- DropForeignKey (safe)
ALTER TABLE IF EXISTS "LeaderboardConfig"
    DROP CONSTRAINT IF EXISTS "LeaderboardConfig_gameId_fkey";

ALTER TABLE IF EXISTS "LeaderboardScore"
    DROP CONSTRAINT IF EXISTS "LeaderboardScore_leaderboardId_fkey";

ALTER TABLE IF EXISTS "LeaderboardScore"
    DROP CONSTRAINT IF EXISTS "LeaderboardScore_userId_fkey";

-- DropTable (safe)
DROP TABLE IF EXISTS "LeaderboardConfig";
DROP TABLE IF EXISTS "LeaderboardScore";


-- DropEnum (safe)
DROP TYPE IF EXISTS "LeaderboardPeriod";
DROP TYPE IF EXISTS "LeaderboardSourceType";
DROP TYPE IF EXISTS "LeaderboardStrategy";
DROP TYPE IF EXISTS "RewardToken";

-- CreateTable
CREATE TABLE "MineriftLeaderboard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "periodType" "LeaderboardPeriodType" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "bestScoreMs" INTEGER NOT NULL,
    "bestScoredAt" TIMESTAMP(3) NOT NULL,
    "bestRankInRoom" INTEGER NOT NULL,
    "bestRoomId" TEXT NOT NULL,
    "playCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MineriftLeaderboard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FightArenaLeaderboard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "periodType" "LeaderboardPeriodType" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "matches" INTEGER NOT NULL DEFAULT 0,
    "winRate" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "lastMatchAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FightArenaLeaderboard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MergefallLeaderboard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "periodType" "LeaderboardPeriodType" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "bestScore" INTEGER NOT NULL DEFAULT 0,
    "bestRunId" TEXT,
    "bestFinishedAt" TIMESTAMP(3),
    "playCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MergefallLeaderboard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketLeaderboard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "periodType" "LeaderboardPeriodType" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "positionsCount" INTEGER NOT NULL DEFAULT 0,
    "sumPnlPercent" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "avgPnlPercent" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "lastPositionClosedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketLeaderboard_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MineriftLeaderboard_periodType_periodStart_idx" ON "MineriftLeaderboard"("periodType", "periodStart");

-- CreateIndex
CREATE INDEX "MineriftLeaderboard_bestScoreMs_bestScoredAt_idx" ON "MineriftLeaderboard"("bestScoreMs", "bestScoredAt");

-- CreateIndex
CREATE UNIQUE INDEX "MineriftLeaderboard_userId_periodType_periodStart_key" ON "MineriftLeaderboard"("userId", "periodType", "periodStart");

-- CreateIndex
CREATE INDEX "FightArenaLeaderboard_periodType_periodStart_idx" ON "FightArenaLeaderboard"("periodType", "periodStart");

-- CreateIndex
CREATE INDEX "FightArenaLeaderboard_winRate_matches_idx" ON "FightArenaLeaderboard"("winRate", "matches");

-- CreateIndex
CREATE UNIQUE INDEX "FightArenaLeaderboard_userId_periodType_periodStart_key" ON "FightArenaLeaderboard"("userId", "periodType", "periodStart");

-- CreateIndex
CREATE INDEX "MergefallLeaderboard_periodType_periodStart_idx" ON "MergefallLeaderboard"("periodType", "periodStart");

-- CreateIndex
CREATE INDEX "MergefallLeaderboard_bestScore_idx" ON "MergefallLeaderboard"("bestScore");

-- CreateIndex
CREATE UNIQUE INDEX "MergefallLeaderboard_userId_periodType_periodStart_key" ON "MergefallLeaderboard"("userId", "periodType", "periodStart");

-- CreateIndex
CREATE INDEX "MarketLeaderboard_periodType_periodStart_idx" ON "MarketLeaderboard"("periodType", "periodStart");

-- CreateIndex
CREATE INDEX "MarketLeaderboard_avgPnlPercent_positionsCount_idx" ON "MarketLeaderboard"("avgPnlPercent", "positionsCount");

-- CreateIndex
CREATE UNIQUE INDEX "MarketLeaderboard_userId_periodType_periodStart_key" ON "MarketLeaderboard"("userId", "periodType", "periodStart");

-- AddForeignKey
ALTER TABLE "MineriftLeaderboard" ADD CONSTRAINT "MineriftLeaderboard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FightArenaLeaderboard" ADD CONSTRAINT "FightArenaLeaderboard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MergefallLeaderboard" ADD CONSTRAINT "MergefallLeaderboard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketLeaderboard" ADD CONSTRAINT "MarketLeaderboard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
