-- DropForeignKey
ALTER TABLE "TradePair" DROP CONSTRAINT "TradePair_baseItemId_fkey";

-- DropForeignKey
ALTER TABLE "TradePair" DROP CONSTRAINT "TradePair_quoteItemId_fkey";

-- AddForeignKey
ALTER TABLE "TradePair" ADD CONSTRAINT "TradePair_baseItemId_fkey" FOREIGN KEY ("baseItemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradePair" ADD CONSTRAINT "TradePair_quoteItemId_fkey" FOREIGN KEY ("quoteItemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;
