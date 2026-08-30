/*
  Warnings:

  - You are about to drop the `ExchangeOffer` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ExchangeTrade` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "ExchangeOffer" DROP CONSTRAINT "ExchangeOffer_makerId_fkey";

-- DropForeignKey
ALTER TABLE "ExchangeTrade" DROP CONSTRAINT "ExchangeTrade_fromUserId_fkey";

-- DropForeignKey
ALTER TABLE "ExchangeTrade" DROP CONSTRAINT "ExchangeTrade_offerId_fkey";

-- DropForeignKey
ALTER TABLE "ExchangeTrade" DROP CONSTRAINT "ExchangeTrade_toUserId_fkey";

-- DropTable
DROP TABLE "ExchangeOffer";

-- DropTable
DROP TABLE "ExchangeTrade";

-- DropEnum
DROP TYPE "FundingStatus";

-- DropEnum
DROP TYPE "OfferStatus";

-- DropEnum
DROP TYPE "TradeStatus";
