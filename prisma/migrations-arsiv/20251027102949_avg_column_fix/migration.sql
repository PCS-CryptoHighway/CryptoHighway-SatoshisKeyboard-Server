/*
  Warnings:

  - You are about to drop the column `avg_totalMargin` on the `LeaderboardScore` table. All the data in the column will be lost.
  - You are about to drop the column `avg_totalPnl` on the `LeaderboardScore` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "LeaderboardScore" DROP COLUMN "avg_totalMargin",
DROP COLUMN "avg_totalPnl",
ADD COLUMN     "avg_denominator" DECIMAL(20,2),
ADD COLUMN     "avg_numerator" DECIMAL(20,2);
