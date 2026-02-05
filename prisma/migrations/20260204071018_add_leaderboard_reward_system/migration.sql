/*
  Warnings:

  - You are about to drop the column `configId` on the `LeaderboardRewardDistribution` table. All the data in the column will be lost.
  - You are about to drop the column `periodDate` on the `LeaderboardRewardDistribution` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[leaderboardId,periodType,periodStart]` on the table `LeaderboardRewardDistribution` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `leaderboardId` to the `LeaderboardRewardDistribution` table without a default value. This is not possible if the table is not empty.
  - Added the required column `periodStart` to the `LeaderboardRewardDistribution` table without a default value. This is not possible if the table is not empty.
  - Added the required column `periodType` to the `LeaderboardRewardDistribution` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `LeaderboardRewardTier` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "LeaderboardRewardDistribution" DROP CONSTRAINT "LeaderboardRewardDistribution_configId_fkey";

-- DropIndex
DROP INDEX "LeaderboardRewardConfig_isActive_idx";

-- DropIndex
DROP INDEX "LeaderboardRewardDistribution_configId_periodDate_key";

-- AlterTable
ALTER TABLE "LeaderboardRewardDistribution" DROP COLUMN "configId",
DROP COLUMN "periodDate",
ADD COLUMN     "leaderboardId" TEXT NOT NULL,
ADD COLUMN     "periodStart" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "periodType" "LeaderboardPeriodType" NOT NULL;

-- AlterTable
ALTER TABLE "LeaderboardRewardTier" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "LeaderboardRewardDistribution_leaderboardId_periodType_peri_key" ON "LeaderboardRewardDistribution"("leaderboardId", "periodType", "periodStart");
