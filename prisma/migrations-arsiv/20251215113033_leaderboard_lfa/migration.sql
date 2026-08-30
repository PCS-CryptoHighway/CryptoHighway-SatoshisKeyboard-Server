-- CreateTable
CREATE TABLE "LfaLeaderboard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "periodType" "LeaderboardPeriodType" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "bestScore" INTEGER NOT NULL DEFAULT 0,
    "bestScoredAt" TIMESTAMP(3),
    "playCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LfaLeaderboard_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LfaLeaderboard_periodType_periodStart_idx" ON "LfaLeaderboard"("periodType", "periodStart");

-- CreateIndex
CREATE INDEX "LfaLeaderboard_bestScore_idx" ON "LfaLeaderboard"("bestScore");

-- CreateIndex
CREATE UNIQUE INDEX "LfaLeaderboard_userId_periodType_periodStart_key" ON "LfaLeaderboard"("userId", "periodType", "periodStart");

-- AddForeignKey
ALTER TABLE "LfaLeaderboard" ADD CONSTRAINT "LfaLeaderboard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
