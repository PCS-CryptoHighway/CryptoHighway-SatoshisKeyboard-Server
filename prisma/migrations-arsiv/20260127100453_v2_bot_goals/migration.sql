-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BotStrategy" ADD VALUE 'VALUE_HUNTER';
ALTER TYPE "BotStrategy" ADD VALUE 'ARBITRAGEUR';

-- AlterTable
ALTER TABLE "TradingBot" ADD COLUMN     "currentStep" TEXT,
ADD COLUMN     "lastGoalAt" TIMESTAMP(3),
ADD COLUMN     "planJson" JSONB,
ADD COLUMN     "targetAction" TEXT,
ADD COLUMN     "targetItemId" TEXT,
ADD COLUMN     "targetQuantity" INTEGER;

-- CreateIndex
CREATE INDEX "TradingBot_targetItemId_idx" ON "TradingBot"("targetItemId");
