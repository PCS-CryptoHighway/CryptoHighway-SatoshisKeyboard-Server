-- CreateEnum
CREATE TYPE "StrategyMode" AS ENUM ('BARBELL', 'SIGNAL_FOLLOW');

-- AlterTable
ALTER TABLE "Wallet" ADD COLUMN "strategyMode" "StrategyMode" NOT NULL DEFAULT 'BARBELL';
