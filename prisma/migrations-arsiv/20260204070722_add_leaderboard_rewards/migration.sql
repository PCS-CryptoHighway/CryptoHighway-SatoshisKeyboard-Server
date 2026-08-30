-- CreateTable
CREATE TABLE "LeaderboardRewardConfig" (
    "id" TEXT NOT NULL,
    "leaderboardId" TEXT NOT NULL,
    "periodType" "LeaderboardPeriodType" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaderboardRewardConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeaderboardRewardTier" (
    "id" TEXT NOT NULL,
    "configId" TEXT NOT NULL,
    "minRank" INTEGER NOT NULL,
    "maxRank" INTEGER NOT NULL,
    "rewards" JSONB NOT NULL,

    CONSTRAINT "LeaderboardRewardTier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeaderboardRewardDistribution" (
    "id" TEXT NOT NULL,
    "configId" TEXT NOT NULL,
    "periodDate" TIMESTAMP(3) NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL,
    "meta" JSONB,

    CONSTRAINT "LeaderboardRewardDistribution_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeaderboardRewardConfig_isActive_idx" ON "LeaderboardRewardConfig"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "LeaderboardRewardConfig_leaderboardId_periodType_key" ON "LeaderboardRewardConfig"("leaderboardId", "periodType");

-- CreateIndex
CREATE INDEX "LeaderboardRewardTier_configId_idx" ON "LeaderboardRewardTier"("configId");

-- CreateIndex
CREATE UNIQUE INDEX "LeaderboardRewardDistribution_configId_periodDate_key" ON "LeaderboardRewardDistribution"("configId", "periodDate");

-- AddForeignKey
ALTER TABLE "LeaderboardRewardTier" ADD CONSTRAINT "LeaderboardRewardTier_configId_fkey" FOREIGN KEY ("configId") REFERENCES "LeaderboardRewardConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaderboardRewardDistribution" ADD CONSTRAINT "LeaderboardRewardDistribution_configId_fkey" FOREIGN KEY ("configId") REFERENCES "LeaderboardRewardConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;
