-- CreateEnum
CREATE TYPE "LeaderboardPeriod" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'ALL_TIME');

-- CreateEnum
CREATE TYPE "LeaderboardStrategy" AS ENUM ('AVG', 'BEST');

-- CreateEnum
CREATE TYPE "LeaderboardSourceType" AS ENUM ('POSITION', 'GAME');

-- CreateEnum
CREATE TYPE "RewardToken" AS ENUM ('PCS', 'P1X');

-- CreateTable
CREATE TABLE "LeaderboardConfig" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "strategy" "LeaderboardStrategy" NOT NULL,
    "rewardToken" "RewardToken" NOT NULL,
    "sourceType" "LeaderboardSourceType" NOT NULL,
    "gameId" TEXT,
    "positionMode" "PositionMode",

    CONSTRAINT "LeaderboardConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeaderboardScore" (
    "id" TEXT NOT NULL,
    "leaderboardId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "period" "LeaderboardPeriod" NOT NULL,
    "periodTimestamp" TIMESTAMP(3) NOT NULL,
    "score" DECIMAL(20,2) NOT NULL,
    "avg_totalPnl" DECIMAL(20,2),
    "avg_totalMargin" DECIMAL(20,2),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaderboardScore_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeaderboardConfig_sourceType_idx" ON "LeaderboardConfig"("sourceType");

-- CreateIndex
CREATE INDEX "LeaderboardScore_leaderboardId_period_periodTimestamp_score_idx" ON "LeaderboardScore"("leaderboardId", "period", "periodTimestamp", "score" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "LeaderboardScore_userId_leaderboardId_period_periodTimestam_key" ON "LeaderboardScore"("userId", "leaderboardId", "period", "periodTimestamp");

-- AddForeignKey
ALTER TABLE "LeaderboardScore" ADD CONSTRAINT "LeaderboardScore_leaderboardId_fkey" FOREIGN KEY ("leaderboardId") REFERENCES "LeaderboardConfig"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaderboardScore" ADD CONSTRAINT "LeaderboardScore_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
