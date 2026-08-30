-- CreateEnum
CREATE TYPE "RewardCampaignType" AS ENUM ('NEW_USER_DAILY');

-- CreateEnum
CREATE TYPE "RewardTaskType" AS ENUM ('APPLY_SIGNAL_ONCE', 'LOGIN_ONCE', 'CREATE_ORDER_AT_LEAST_N');

-- CreateEnum
CREATE TYPE "UserRewardStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'COMPLETED');

-- CreateTable
CREATE TABLE "RewardCampaign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "RewardCampaignType" NOT NULL DEFAULT 'NEW_USER_DAILY',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "durationDays" INTEGER NOT NULL DEFAULT 30,
    "totalPotentialRewardUsd" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RewardCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardDailyTask" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "dayIndex" INTEGER NOT NULL,
    "taskType" "RewardTaskType" NOT NULL,
    "taskParams" JSONB,
    "rewardUsd" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RewardDailyTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserRewardCampaign" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "status" "UserRewardStatus" NOT NULL DEFAULT 'ACTIVE',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserRewardCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserRewardProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "userCampaignId" TEXT NOT NULL,
    "dayIndex" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "taskCompleted" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" TIMESTAMP(3),
    "claimedAt" TIMESTAMP(3),
    "claimedAmountUsd" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserRewardProgress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RewardCampaign_isActive_type_idx" ON "RewardCampaign"("isActive", "type");

-- CreateIndex
CREATE INDEX "RewardDailyTask_campaignId_dayIndex_idx" ON "RewardDailyTask"("campaignId", "dayIndex");

-- CreateIndex
CREATE UNIQUE INDEX "RewardDailyTask_campaignId_dayIndex_key" ON "RewardDailyTask"("campaignId", "dayIndex");

-- CreateIndex
CREATE INDEX "UserRewardCampaign_userId_status_idx" ON "UserRewardCampaign"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "UserRewardCampaign_userId_campaignId_key" ON "UserRewardCampaign"("userId", "campaignId");

-- CreateIndex
CREATE INDEX "UserRewardProgress_userId_date_idx" ON "UserRewardProgress"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "UserRewardProgress_userId_campaignId_dayIndex_key" ON "UserRewardProgress"("userId", "campaignId", "dayIndex");

-- AddForeignKey
ALTER TABLE "RewardDailyTask" ADD CONSTRAINT "RewardDailyTask_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "RewardCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRewardCampaign" ADD CONSTRAINT "UserRewardCampaign_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRewardCampaign" ADD CONSTRAINT "UserRewardCampaign_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "RewardCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRewardProgress" ADD CONSTRAINT "UserRewardProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRewardProgress" ADD CONSTRAINT "UserRewardProgress_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "RewardCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRewardProgress" ADD CONSTRAINT "UserRewardProgress_userCampaignId_fkey" FOREIGN KEY ("userCampaignId") REFERENCES "UserRewardCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
