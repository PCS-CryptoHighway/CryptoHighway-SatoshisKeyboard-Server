-- DropForeignKey
ALTER TABLE "ExchangeOrder" DROP CONSTRAINT "ExchangeOrder_sellerId_fkey";

-- AddForeignKey
ALTER TABLE "ExchangeOrder" ADD CONSTRAINT "ExchangeOrder_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
