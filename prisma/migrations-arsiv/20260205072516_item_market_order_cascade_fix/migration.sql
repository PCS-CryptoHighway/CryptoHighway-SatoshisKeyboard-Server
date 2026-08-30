-- DropForeignKey
ALTER TABLE "MarketOrder" DROP CONSTRAINT "MarketOrder_tradePairId_fkey";

-- DropForeignKey
ALTER TABLE "MarketTrade" DROP CONSTRAINT "MarketTrade_tradePairId_fkey";

-- AddForeignKey
ALTER TABLE "MarketOrder" ADD CONSTRAINT "MarketOrder_tradePairId_fkey" FOREIGN KEY ("tradePairId") REFERENCES "TradePair"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketTrade" ADD CONSTRAINT "MarketTrade_tradePairId_fkey" FOREIGN KEY ("tradePairId") REFERENCES "TradePair"("id") ON DELETE CASCADE ON UPDATE CASCADE;
