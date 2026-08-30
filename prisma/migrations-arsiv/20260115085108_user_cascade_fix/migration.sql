-- DropForeignKey
ALTER TABLE "MarketTrade" DROP CONSTRAINT "MarketTrade_buyOrderId_fkey";

-- DropForeignKey
ALTER TABLE "MarketTrade" DROP CONSTRAINT "MarketTrade_sellOrderId_fkey";

-- AddForeignKey
ALTER TABLE "MarketTrade" ADD CONSTRAINT "MarketTrade_buyOrderId_fkey" FOREIGN KEY ("buyOrderId") REFERENCES "MarketOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketTrade" ADD CONSTRAINT "MarketTrade_sellOrderId_fkey" FOREIGN KEY ("sellOrderId") REFERENCES "MarketOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
