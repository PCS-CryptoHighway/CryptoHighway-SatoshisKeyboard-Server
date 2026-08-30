-- CreateEnum
CREATE TYPE "BotStrategy" AS ENUM ('MARKET_MAKER', 'RANDOM_TRADER', 'TREND_FOLLOWER');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isBot" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "TradingBot" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "strategy" "BotStrategy" NOT NULL DEFAULT 'RANDOM_TRADER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastTradeAt" TIMESTAMP(3),
    "tradeCount" INTEGER NOT NULL DEFAULT 0,
    "config" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TradingBot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TradingBot_userId_key" ON "TradingBot"("userId");

-- CreateIndex
CREATE INDEX "TradingBot_isActive_idx" ON "TradingBot"("isActive");

-- CreateIndex
CREATE INDEX "TradingBot_strategy_idx" ON "TradingBot"("strategy");

-- AddForeignKey
ALTER TABLE "TradingBot" ADD CONSTRAINT "TradingBot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
