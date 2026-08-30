-- CreateEnum
CREATE TYPE "TradeQuoteAsset" AS ENUM ('USD', 'ITEM');

-- CreateEnum
CREATE TYPE "TradePairStatus" AS ENUM ('ACTIVE', 'PAUSED', 'DEPRECATED');

-- CreateEnum
CREATE TYPE "MarketOrderSide" AS ENUM ('BUY', 'SELL');

-- CreateEnum
CREATE TYPE "MarketOrderType" AS ENUM ('LIMIT', 'MARKET');

-- CreateEnum
CREATE TYPE "MarketOrderStatus" AS ENUM ('OPEN', 'PARTIAL', 'FILLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MarketItemReservationStatus" AS ENUM ('ACTIVE', 'CONSUMED', 'CANCELLED');

-- CreateTable
CREATE TABLE "TradePair" (
    "id" TEXT NOT NULL,
    "baseItemId" TEXT NOT NULL,
    "quoteAsset" "TradeQuoteAsset" NOT NULL,
    "quoteItemId" TEXT,
    "status" "TradePairStatus" NOT NULL DEFAULT 'ACTIVE',
    "minQuantity" INTEGER NOT NULL DEFAULT 1,
    "pricePrecision" INTEGER NOT NULL DEFAULT 2,
    "lastPrice" DECIMAL(36,6),
    "volume24h" DECIMAL(36,2) NOT NULL DEFAULT 0,
    "priceChange24h" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TradePair_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketOrder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tradePairId" TEXT NOT NULL,
    "side" "MarketOrderSide" NOT NULL,
    "type" "MarketOrderType" NOT NULL,
    "status" "MarketOrderStatus" NOT NULL DEFAULT 'OPEN',
    "price" DECIMAL(36,6),
    "quantity" INTEGER NOT NULL,
    "filledQuantity" INTEGER NOT NULL DEFAULT 0,
    "remainingQty" INTEGER NOT NULL,
    "reservedItemId" TEXT,
    "reservedAmount" DECIMAL(36,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "filledAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "MarketOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketTrade" (
    "id" TEXT NOT NULL,
    "tradePairId" TEXT NOT NULL,
    "buyOrderId" TEXT NOT NULL,
    "sellOrderId" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "price" DECIMAL(36,6) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "totalAmount" DECIMAL(36,2) NOT NULL,
    "executedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketTrade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketItemReservation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "userItemId" TEXT NOT NULL,
    "marketOrderId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "consumedQuantity" INTEGER NOT NULL DEFAULT 0,
    "status" "MarketItemReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketItemReservation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TradePair_status_idx" ON "TradePair"("status");

-- CreateIndex
CREATE UNIQUE INDEX "TradePair_baseItemId_quoteAsset_quoteItemId_key" ON "TradePair"("baseItemId", "quoteAsset", "quoteItemId");

-- CreateIndex
CREATE INDEX "MarketOrder_tradePairId_side_status_price_idx" ON "MarketOrder"("tradePairId", "side", "status", "price");

-- CreateIndex
CREATE INDEX "MarketOrder_userId_status_idx" ON "MarketOrder"("userId", "status");

-- CreateIndex
CREATE INDEX "MarketOrder_status_createdAt_idx" ON "MarketOrder"("status", "createdAt");

-- CreateIndex
CREATE INDEX "MarketTrade_tradePairId_executedAt_idx" ON "MarketTrade"("tradePairId", "executedAt");

-- CreateIndex
CREATE INDEX "MarketTrade_buyerId_executedAt_idx" ON "MarketTrade"("buyerId", "executedAt");

-- CreateIndex
CREATE INDEX "MarketTrade_sellerId_executedAt_idx" ON "MarketTrade"("sellerId", "executedAt");

-- CreateIndex
CREATE UNIQUE INDEX "MarketItemReservation_marketOrderId_key" ON "MarketItemReservation"("marketOrderId");

-- CreateIndex
CREATE INDEX "MarketItemReservation_userId_itemId_status_idx" ON "MarketItemReservation"("userId", "itemId", "status");

-- CreateIndex
CREATE INDEX "MarketItemReservation_userItemId_status_idx" ON "MarketItemReservation"("userItemId", "status");

-- AddForeignKey
ALTER TABLE "TradePair" ADD CONSTRAINT "TradePair_baseItemId_fkey" FOREIGN KEY ("baseItemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradePair" ADD CONSTRAINT "TradePair_quoteItemId_fkey" FOREIGN KEY ("quoteItemId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketOrder" ADD CONSTRAINT "MarketOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketOrder" ADD CONSTRAINT "MarketOrder_tradePairId_fkey" FOREIGN KEY ("tradePairId") REFERENCES "TradePair"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketTrade" ADD CONSTRAINT "MarketTrade_tradePairId_fkey" FOREIGN KEY ("tradePairId") REFERENCES "TradePair"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketTrade" ADD CONSTRAINT "MarketTrade_buyOrderId_fkey" FOREIGN KEY ("buyOrderId") REFERENCES "MarketOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketTrade" ADD CONSTRAINT "MarketTrade_sellOrderId_fkey" FOREIGN KEY ("sellOrderId") REFERENCES "MarketOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketItemReservation" ADD CONSTRAINT "MarketItemReservation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketItemReservation" ADD CONSTRAINT "MarketItemReservation_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketItemReservation" ADD CONSTRAINT "MarketItemReservation_userItemId_fkey" FOREIGN KEY ("userItemId") REFERENCES "UserItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketItemReservation" ADD CONSTRAINT "MarketItemReservation_marketOrderId_fkey" FOREIGN KEY ("marketOrderId") REFERENCES "MarketOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
