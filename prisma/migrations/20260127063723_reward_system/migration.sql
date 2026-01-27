-- AlterEnum
ALTER TYPE "RewardCampaignType" ADD VALUE 'FIRST_N_USERS';

-- AlterTable
ALTER TABLE "RewardCampaign" ADD COLUMN     "currentParticipants" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "maxParticipants" INTEGER,
ADD COLUMN     "rewards" JSONB;

-- AlterTable
ALTER TABLE "RewardDailyTask" ADD COLUMN     "rewards" JSONB;
